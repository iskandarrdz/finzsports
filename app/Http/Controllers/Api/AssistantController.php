<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FinzActions;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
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

    public function __construct(private FinzActions $finz) {}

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

        for ($step = 0; $step < 5; $step++) {
            try {
                $response = Http::withToken(config('services.ai.key'))->timeout(30)->post(config('services.ai.url'), [
                    'model' => config('services.ai.model'),
                    'messages' => $messages,
                    'tools' => $this->tools(),
                ]);
            } catch (ConnectionException $e) {
                report($e);

                return $this->say(__('The assistant is busy. Please try again.'), 502);
            }

            if ($response->failed()) {
                report(new \RuntimeException('AI error '.$response->status().': '.Str::limit($response->body(), 500)));

                return $this->say(__('The assistant is busy. Please try again.'), 502);
            }

            $msg = $response->json('choices.0.message');
            if (empty($msg['tool_calls'])) {
                return $this->say($msg['content'] ?? __('Sorry, please say that again.'));
            }

            $messages[] = $msg; // send back unchanged (Gemini needs its extra fields)

            foreach ($msg['tool_calls'] as $call) {
                $name = $call['function']['name'];
                $args = json_decode($call['function']['arguments'] ?: '{}', true) ?? [];

                try {
                    if (in_array($name, ['book_court', 'host_social_match'], true)) {
                        return $this->propose($request, $name, $args); // never writes here
                    }

                    $result = match ($name) {
                        'list_courts' => $this->finz->listCourts(),
                        'check_availability' => $this->finz->availability($args),
                        default => ['error' => 'Unknown tool'],
                    };
                } catch (ValidationException|HttpException $e) {
                    $result = ['error' => $e->getMessage()];
                }

                $messages[] = ['role' => 'tool', 'tool_call_id' => $call['id'], 'content' => json_encode($result)];
            }
        }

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
            return $this->say(__('That request expired. Please ask again.'), 410);
        }
        Cache::forget("ai_pending:{$token}");

        try {
            $url = $this->finz->execute($user, $pending['action'], $pending['data'], $pending['total']);
        } catch (ValidationException|HttpException $e) {
            return $this->say($e->getMessage(), 422);
        } catch (ApiErrorException $e) {
            report($e);

            return $this->say(__('The payment gateway is unavailable right now. Please try again.'), 502);
        } catch (\Throwable $e) {
            report($e);

            return $this->say(__('Something went wrong. Check My Bookings before trying again.'), 500);
        }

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
