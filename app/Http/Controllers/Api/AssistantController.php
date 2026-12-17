<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FinzActions;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\ApiErrorException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Chat with Gemini. The model can only read courts and propose a booking or match;
 * saving happens in confirm(), from a single-use token tied to the member who asked.
 */
class AssistantController extends Controller
{
    private const CONFIRM_MINUTES = 5;

    private const CALL_SECONDS = 12;    // one Gemini call
    private const GIVE_UP_AFTER = 30;   // start no new model after this long
    private const REST_MINUTES = 3;     // how long a failing model is skipped

    private string $trace = '';
    private float $started = 0;

    public function __construct(private FinzActions $finz)
    {
        abort_unless(config('services.ai.enabled'), 404); // AI_ASSISTANT in .env
    }

    /** POST /api/assistant/chat  {messages: [{role, content}]} */
    public function chat(Request $request): JsonResponse
    {
        $input = $request->validate([
            'messages' => 'required|array|min:1|max:20',
            'messages.*.role' => 'required|in:user,assistant',
            'messages.*.content' => 'required|string|max:1000',
        ]);

        if (! config('services.ai.key')) {
            return $this->say(__('The assistant is not set up yet. Please use the booking page.'), 503);
        }

        // Only role and content are passed on, so a client can't smuggle in tool calls
        $messages = [
            ['role' => 'system', 'content' => $this->instructions()],
            ...array_map(fn ($m) => ['role' => $m['role'], 'content' => $m['content']], $input['messages']),
        ];

        $models = $this->models();
        $this->log('info', 'chat received', ['user' => $request->user()->userID, 'messages' => count($input['messages']), 'lang' => app()->getLocale(), 'models' => implode(',', $models)]);

        foreach ($models as $model) {
            if ($this->elapsed() >= self::GIVE_UP_AFTER) {
                break;
            }
            if ($response = $this->converse($request, $model, $messages)) {
                return $response;
            }
        }

        $this->log('error', 'chat failed: no model answered');

        return $this->say(__('The assistant is busy. Please try again.'), 502);
    }

    /**
     * One full exchange with one model. Null means "that model failed, try the next": the whole
     * exchange restarts, which is safe because tools only read or propose.
     */
    private function converse(Request $request, string $model, array $messages): ?JsonResponse
    {
        for ($step = 1; $step <= 5; $step++) {
            $sent = microtime(true);
            try {
                $response = Http::withToken(config('services.ai.key'))->timeout(self::CALL_SECONDS)->post(config('services.ai.url'), [
                    'model' => $model,
                    'messages' => $messages,
                    'tools' => $this->tools(),
                ]);
            } catch (ConnectionException $e) {
                $this->log('warning', 'gemini no answer', ['model' => $model, 'step' => $step, 'seconds' => $this->since($sent), 'error' => Str::limit($e->getMessage(), 120)]);

                return $this->rest($model);
            }

            if ($response->failed()) {
                $reason = $response->json('error.message') ?? $response->json('0.error.message') ?? $response->body();
                $this->log('warning', 'gemini error', ['model' => $model, 'step' => $step, 'status' => $response->status(), 'seconds' => $this->since($sent), 'error' => Str::limit($reason, 200)]);

                // Overloaded, rate limited or retired: another model may work. A bad key or request won't.
                if (in_array($response->status(), [404, 408, 429], true) || $response->status() >= 500) {
                    return $this->rest($model);
                }
                $this->log('error', 'chat failed: Gemini rejected the request, check the AI settings');

                return $this->say(__('The assistant is busy. Please try again.'), 502);
            }

            $msg = $response->json('choices.0.message');
            $this->log('info', 'gemini ok', ['model' => $model, 'step' => $step, 'seconds' => $this->since($sent), 'wants' => collect($msg['tool_calls'] ?? [])->pluck('function.name')->implode(',') ?: 'reply']);

            if (empty($msg['tool_calls'])) {
                $this->log('info', 'chat answered', ['total_seconds' => $this->elapsed()]);

                return $this->say($msg['content'] ?? __('Sorry, please say that again.'));
            }

            $messages[] = $msg; // send back unchanged (Gemini needs its extra fields)

            foreach ($msg['tool_calls'] as $call) {
                $name = $call['function']['name'];
                $args = json_decode($call['function']['arguments'] ?: '{}', true) ?? [];

                try {
                    if (in_array($name, ['book_court', 'host_social_match'], true)) {
                        $proposal = $this->propose($request, $name, $args); // never writes here
                        $this->log('info', 'proposal sent, waiting for confirm', ['tool' => $name, 'total_seconds' => $this->elapsed()]);

                        return $proposal;
                    }

                    $result = match ($name) {
                        'list_courts' => $this->finz->listCourts(),
                        'check_availability' => $this->finz->availability($args),
                        default => ['error' => 'Unknown tool'],
                    };
                    $this->log('info', 'tool ran', ['tool' => $name]);
                } catch (ValidationException|HttpException $e) {
                    $this->log('info', 'tool refused', ['tool' => $name, 'why' => $e->getMessage()]);
                    $result = ['error' => $e->getMessage()];
                }

                $messages[] = ['role' => 'tool', 'tool_call_id' => $call['id'], 'content' => json_encode($result)];
            }
        }

        $this->log('warning', 'chat stopped after 5 steps');

        return $this->say(__('Sorry, I could not finish that. Please try again.'));
    }

    /** POST /api/assistant/confirm  {token} */
    public function confirm(Request $request): JsonResponse
    {
        $token = $request->validate(['token' => 'required|uuid'])['token'];
        $user = $request->user();
        $pending = Cache::get("ai_pending:{$token}");

        // Someone else's token is answered like an unknown one, and left for its owner.
        // The lock is atomic and never released, so two quick confirms can't both run.
        if (! $pending
            || $pending['user'] !== $user->userID
            || now()->timestamp >= $pending['expires_at']
            || ! Cache::lock("ai_used:{$token}", 600)->get()) {
            $this->log('info', 'confirm refused: expired, used or not yours', ['user' => $user->userID]);

            return $this->say(__('That request expired. Please ask again.'), 410);
        }
        Cache::forget("ai_pending:{$token}");
        $this->log('info', 'confirm started', ['user' => $user->userID, 'action' => $pending['action']]);

        try {
            $url = $this->finz->execute($user, $pending['action'], $pending['data'], $pending['total']);
        } catch (ValidationException|HttpException $e) {
            $this->log('info', 'confirm refused', ['why' => $e->getMessage()]);

            return $this->say($e->getMessage(), 422);
        } catch (ApiErrorException $e) {
            report($e);
            $this->log('error', 'confirm failed: Stripe', ['error' => Str::limit($e->getMessage(), 200)]);

            return $this->say(__('The payment gateway is unavailable right now. Please try again.'), 502);
        } catch (\Throwable $e) {
            report($e);
            $this->log('error', 'confirm failed', ['error' => Str::limit($e->getMessage(), 200)]);

            return $this->say(__('Something went wrong. Check My Bookings before trying again.'), 500);
        }

        $this->log('info', 'confirm ok: court held, sent to payment', ['total_seconds' => $this->elapsed()]);

        return response()->json([
            'reply' => __('Your court is held. Taking you to the payment page.'),
            'checkoutUrl' => $url,
        ], 201);
    }

    /** POST /api/assistant/cancel  {token} */
    public function cancel(Request $request): JsonResponse
    {
        $token = $request->validate(['token' => 'required|uuid'])['token'];

        if ((Cache::get("ai_pending:{$token}")['user'] ?? null) === $request->user()->userID) {
            Cache::forget("ai_pending:{$token}");
            $this->log('info', 'proposal cancelled', ['user' => $request->user()->userID]);
        }

        return $this->say(__('Okay, cancelled.'));
    }

    private function propose(Request $request, string $action, array $args): JsonResponse
    {
        $proposal = $this->finz->prepare($action, $args);

        $token = (string) Str::uuid();
        Cache::put("ai_pending:{$token}", [
            'user' => $request->user()->userID,
            'action' => $action,
            'data' => $proposal['data'],
            'total' => $proposal['total'],
            'expires_at' => now()->addMinutes(self::CONFIRM_MINUTES)->timestamp,
        ], now()->addMinutes(self::CONFIRM_MINUTES));

        return response()->json([
            'reply' => $proposal['summary'].' '.__('Shall I confirm?'),
            'pending' => $token,
        ]);
    }

    /** The configured model first, then the fallbacks; models that just failed go to the back. */
    private function models(): array
    {
        return collect([config('services.ai.model'), ...explode(',', (string) config('services.ai.fallbacks'))])
            ->map(fn ($m) => trim((string) $m))->filter()->unique()
            ->sortBy(fn ($m) => Cache::has("ai_resting:{$m}") ? 1 : 0)
            ->values()->all();
    }

    private function rest(string $model): null
    {
        Cache::put("ai_resting:{$model}", true, now()->addMinutes(self::REST_MINUTES));

        return null;
    }

    /** One line per step in the container log (server panel) and laravel.log. Never message text or keys. */
    private function log(string $level, string $event, array $context = []): void
    {
        if ($this->trace === '') {
            $this->trace = Str::lower(Str::random(6));
            $this->started = microtime(true);
        }
        $details = collect($context)->map(fn ($v, $k) => "$k=".(preg_match('/\s/', (string) $v) ? json_encode((string) $v, JSON_UNESCAPED_UNICODE) : $v))->implode(' ');

        rescue(fn () => Log::channel('assistant')->log($level, trim("[assistant {$this->trace}] $event $details")));
    }

    private function since(float $from): float
    {
        return round(microtime(true) - $from, 1);
    }

    private function elapsed(): float
    {
        return $this->started ? $this->since($this->started) : 0.0;
    }

    private function say(string $reply, int $status = 200): JsonResponse
    {
        return response()->json(['reply' => $reply], $status);
    }

    private function instructions(): string
    {
        $now = now()->locale('en');
        $days = collect(range(0, 13))->map(fn ($i) => $now->copy()->addDays($i)->format('l Y-m-d'))->implode(', ');
        $language = app()->getLocale() === 'ms' ? 'Bahasa Melayu (Malaysia)' : 'English';

        return "You are the FINZ Sports assistant for a sports centre in Malaysia. Now: {$now->format('l, Y-m-d H:i')}. "
            ."Coming days: {$days}. "
            ."Reply in {$language}, or in whichever of English and Bahasa Melayu the user is using, in short plain sentences that sound good read aloud, with no markdown. "
            ."Sports: Badminton, Futsal, Pickleball. Courts open 08:00 to 02:00; bookings last 1 to 6 whole hours and end by 02:00. "
            ."start_hour is 8 to 25. Times after midnight belong to the previous day's session: 1am on Saturday is Friday's date with start_hour 25. "
            ."Use tools for all court data; never invent courts, prices, times or IDs. "
            ."If the sport, date, time or duration is missing, ask one question at a time. Hosting a match also needs a title and the number of players. "
            ."To book or host, call the tool straight away: the app shows the details and asks the user to confirm. Never say something is booked yourself. "
            ."Payment is by card on the next page. For cancelling or anything else, point the user to the relevant page. You only help with FINZ Sports.";
    }

    private function tools(): array
    {
        $fn = fn (string $name, string $desc, array $props = [], ?array $required = null) => ['type' => 'function', 'function' => [
            'name' => $name, 'description' => $desc,
            'parameters' => ['type' => 'object', 'properties' => (object) $props, 'required' => $required ?? array_keys($props)],
        ]];
        $s = ['type' => 'string'];
        $i = ['type' => 'integer'];
        $slot = ['date' => $s + ['description' => 'YYYY-MM-DD'], 'start_hour' => $i, 'duration' => $i + ['description' => 'hours']];

        return [
            $fn('list_courts', 'List all courts with their IDs and sport.'),
            $fn('check_availability', 'Which courts of a sport are free for a slot, and the total price.',
                ['sport' => $s + ['enum' => ['Badminton', 'Futsal', 'Pickleball']]] + $slot),
            $fn('book_court', 'Prepare a booking of one or more courts for the user to confirm.',
                ['facility_ids' => ['type' => 'array', 'items' => $i]] + $slot),
            $fn('host_social_match', 'Prepare a social match on one court for the user to confirm.',
                ['facility_id' => $i] + $slot + [
                    'title' => $s,
                    'required_players' => $i + ['description' => 'including the host'],
                    'skill_level' => $s + ['enum' => ['Beginner', 'Intermediate', 'Advanced', 'All Levels']],
                    'description' => $s,
                ],
                ['facility_id', 'date', 'start_hour', 'duration', 'title', 'required_players']),
        ];
    }
}
