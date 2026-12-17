<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Payment;
use App\Models\PricingRule;
use App\Models\User;
use App\Services\PaymentService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Process\Process;
use Tests\Support\FakePaymentService;
use Tests\TestCase;

class AssistantTest extends TestCase
{
    private User $aina;
    private User $ben;
    private string $date;

    protected function setUp(): void
    {
        parent::setUp();

        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]); // indexes

        foreach ([[1, 'Badminton Court 1'], [2, 'Badminton Court 2']] as [$id, $name]) {
            Facility::create(['facilityName' => $name, 'facilityType' => 'Badminton']);
        }
        foreach (['Mon-Thu', 'Fri-Sat', 'Sun', 'PH'] as $group) {
            PricingRule::create(['facilityType' => 'Badminton', 'dayGroup' => $group, 'startTime' => '08:00:00', 'endTime' => '23:00:00', 'hourlyRate' => 20]);
        }
        $this->aina = $this->member('aina');
        $this->ben = $this->member('ben');
        $this->date = now()->addDays(3)->toDateString();

        $this->app->bind(PaymentService::class, fn () => new FakePaymentService);
    }

    private function member(string $name, bool $verified = true): User
    {
        $user = User::create(['username' => $name, 'userFullName' => ucfirst($name), 'userEmail' => "$name@example.test", 'password' => 'secret123']);
        if ($verified) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        return $user;
    }

    private function as(User $user): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($user->createToken('test')->plainTextToken);
    }

    private function slot(array $extra = []): array
    {
        return $extra + ['date' => $this->date, 'start_hour' => 20, 'duration' => 1];
    }

    private function toolCall(string $name, array $args): array
    {
        return ['choices' => [['message' => ['role' => 'assistant', 'content' => null, 'tool_calls' => [
            ['id' => 'call_1', 'type' => 'function', 'function' => ['name' => $name, 'arguments' => json_encode($args)]],
        ]]]]];
    }

    private function text(string $content): array
    {
        return ['choices' => [['message' => ['role' => 'assistant', 'content' => $content]]]];
    }

    /** Fakes Gemini asking for one tool, then (if the tool only returns data or an error) replying in words. */
    private function chat(User $user, string $tool, array $args)
    {
        Http::swap(new \Illuminate\Http\Client\Factory); // forget earlier fakes
        Http::fake(['ai.test/*' => Http::sequence()->push($this->toolCall($tool, $args))->push($this->text('model reply'))]);

        return $this->as($user)->postJson('/api/assistant/chat', ['messages' => [['role' => 'user', 'content' => 'book please']]]);
    }

    private function propose(User $user, array $extra = []): string
    {
        $res = $this->chat($user, 'book_court', $this->slot($extra + ['facility_ids' => [1]]))->assertOk();
        $this->assertNotNull($res->json('pending'), (string) $res->json('reply'));

        return $res->json('pending');
    }

    private function confirm(User $user, string $token)
    {
        return $this->as($user)->postJson('/api/assistant/confirm', ['token' => $token]);
    }

    private function pageBooking(User $user)
    {
        return $this->as($user)->postJson('/api/bookings', ['facilityIDs' => [1], 'date' => $this->date, 'startHour' => 20, 'duration' => 1]);
    }

    private function assertNothingSaved(): void
    {
        $this->assertSame([0, 0, 0], [Booking::count(), GameMatch::count(), Payment::count()]);
    }

    public function test_nothing_is_saved_until_confirmed_then_it_is_a_normal_pending_booking(): void
    {
        $token = $this->propose($this->aina);
        $this->assertNothingSaved();

        $res = $this->confirm($this->aina, $token)->assertCreated();
        $this->assertStringStartsWith('https://checkout.test/', $res->json('checkoutUrl'));
        $booking = Booking::first();
        $this->assertSame([$this->aina->userID, 1, '20:00:00', '21:00:00', 'Pending', 'Pending', 20.0],
            [$booking->userID, $booking->facilityID, $booking->startTime, $booking->endTime, $booking->bookingStatus, $booking->paymentStatus, $booking->totalAmount]);
        $this->assertSame(1, Payment::count());
    }

    public function test_hosting_a_match_saves_match_host_and_court_only_after_confirm(): void
    {
        $token = $this->chat($this->aina, 'host_social_match', $this->slot(['facility_id' => 1, 'title' => 'Doubles Night', 'required_players' => 4]))->json('pending');
        $this->assertNothingSaved();

        $this->confirm($this->aina, $token)->assertCreated();
        $match = GameMatch::first();
        $this->assertSame(['Doubles Night', 5.0, 'All Levels'], [$match->matchTitle, $match->costPerPlayer, $match->skillLevel]);
        $this->assertSame([1, 1, 1], [Booking::count(), MatchParticipant::count(), Payment::count()]);
    }

    public function test_the_pages_still_book_and_host_through_the_shared_service(): void
    {
        $this->pageBooking($this->aina)->assertCreated()->assertJsonStructure(['checkoutUrl', 'txnID', 'total']);
        $this->as($this->aina)->postJson('/api/matches', ['facilityID' => 2, 'date' => $this->date, 'startHour' => 20, 'duration' => 1,
            'title' => 'Page match', 'skillLevel' => 'Beginner', 'requiredPlayers' => 4])->assertCreated()->assertJsonStructure(['matchID', 'checkoutUrl']);
        $this->assertSame([2, 1, 2], [Booking::count(), GameMatch::count(), Payment::count()]);
    }

    public function test_a_page_booking_blocks_a_waiting_ai_proposal(): void
    {
        $token = $this->propose($this->aina);
        $this->pageBooking($this->ben)->assertCreated();

        $this->confirm($this->aina, $token)->assertStatus(422);
        $this->assertSame(1, Booking::count());
    }

    public function test_an_ai_booking_blocks_the_page_and_cannot_be_proposed_again(): void
    {
        $this->confirm($this->aina, $this->propose($this->aina))->assertCreated();

        $this->pageBooking($this->ben)->assertStatus(422);
        $this->chat($this->ben, 'book_court', $this->slot(['facility_ids' => [1]]))->assertOk()->assertJsonMissingPath('pending');
        $this->assertSame(1, Booking::count());
    }

    public function test_simultaneous_ai_and_page_bookings_give_one_booking(): void
    {
        foreach (range(1, 3) as $round) {
            Booking::query()->delete();
            Payment::query()->delete();
            $startAt = (string) (microtime(true) + 6);
            $workers = collect([['ai', $this->aina], ['page', $this->ben]])->map(function ($w) use ($startAt) {
                $p = new Process([PHP_BINARY, base_path('tests/Support/race_worker.php'), $w[0], (string) $w[1]->userID, $this->date, $startAt], base_path());
                $p->start();

                return $p;
            });
            $out = $workers->map(function (Process $p) {
                $p->wait();

                return $p->getOutput().$p->getErrorOutput();
            });

            $this->assertSame(1, $out->filter(fn ($o) => $o === 'booked')->count(), "round $round: ".$out->implode(' | '));
            $this->assertSame(1, Booking::where('bookingStatus', '!=', 'Cancelled')->count(), "round $round");
        }
    }

    public function test_past_times_are_refused_when_proposing_and_when_confirming(): void
    {
        $this->travelTo(now()->addDays(3)->setTime(21, 0));
        $this->chat($this->aina, 'book_court', $this->slot(['facility_ids' => [1]]))->assertJsonMissingPath('pending');
        $this->chat($this->aina, 'book_court', ['date' => now()->subDays(2)->toDateString(), 'start_hour' => 20, 'duration' => 1, 'facility_ids' => [1]])->assertJsonMissingPath('pending');

        // Proposed two minutes before the start, confirmed after it
        $this->travelTo(now()->setTime(19, 58));
        $token = $this->propose($this->aina);
        $this->travelTo(now()->setTime(20, 1));
        $this->confirm($this->aina, $token)->assertStatus(422);
        $this->assertNothingSaved();
    }

    public function test_an_expired_confirmation_saves_nothing(): void
    {
        $token = $this->propose($this->aina);
        $this->travel(5)->minutes();

        $this->confirm($this->aina, $token)->assertStatus(410);
        $this->assertNothingSaved();
    }

    public function test_a_token_works_once(): void
    {
        $token = $this->propose($this->aina);
        $this->confirm($this->aina, $token)->assertCreated();
        $this->confirm($this->aina, $token)->assertStatus(410);
        $this->assertSame(1, Booking::count());
    }

    public function test_another_users_token_is_refused_and_still_works_for_its_owner(): void
    {
        $token = $this->propose($this->aina);

        $this->confirm($this->ben, $token)->assertStatus(410);
        $this->as($this->ben)->postJson('/api/assistant/cancel', ['token' => $token])->assertOk();
        $this->assertNothingSaved();

        $this->confirm($this->aina, $token)->assertCreated();
        $this->assertSame($this->aina->userID, Booking::first()->userID);
    }

    public function test_cancel_discards_the_proposal(): void
    {
        $token = $this->propose($this->aina);
        $this->as($this->aina)->postJson('/api/assistant/cancel', ['token' => $token])->assertOk();

        $this->confirm($this->aina, $token)->assertStatus(410);
        $this->assertNothingSaved();
    }

    public function test_login_and_verified_email_are_required(): void
    {
        $this->postJson('/api/assistant/chat', ['messages' => [['role' => 'user', 'content' => 'hi']]])->assertUnauthorized();
        $this->postJson('/api/assistant/confirm', ['token' => fake()->uuid()])->assertUnauthorized();

        $new = $this->member('newbie', verified: false);
        $this->confirm($new, $this->propose($new))->assertForbidden()->assertJsonPath('code', 'email_unverified');
        $this->assertNothingSaved();
    }

    public function test_a_price_change_needs_a_new_confirmation(): void
    {
        $token = $this->propose($this->aina);
        PricingRule::query()->update(['hourlyRate' => 30]);

        $this->confirm($this->aina, $token)->assertStatus(422);
        $this->assertNothingSaved();
    }

    public function test_if_stripe_fails_nothing_is_kept(): void
    {
        $token = $this->propose($this->aina);
        $this->app->bind(PaymentService::class, fn () => new FakePaymentService(fails: true));

        $this->confirm($this->aina, $token)->assertStatus(502);
        $this->assertSame(0, Booking::where('bookingStatus', '!=', 'Cancelled')->count());
    }

    public function test_availability_is_read_from_the_real_bookings_in_malay_too(): void
    {
        $this->pageBooking($this->ben)->assertCreated();
        $this->chat($this->aina, 'check_availability', $this->slot(['sport' => 'Badminton']))->assertJsonPath('reply', 'model reply');
        Http::assertSent(fn ($r) => collect($r['messages'])->where('role', 'tool')->contains(fn ($m) => str_contains($m['content'], '"status":"Booked"')));

        $res = $this->chat($this->aina, 'book_court', $this->slot(['facility_ids' => [2]]));
        $this->assertStringContainsString('Shall I confirm?', $res->json('reply'));
        $this->withHeader('X-Locale', 'ms');
        $this->assertStringContainsString('Sahkan?', $this->chat($this->aina, 'book_court', $this->slot(['facility_ids' => [2]]))->json('reply'));
    }

    private function ask()
    {
        return $this->as($this->aina)->postJson('/api/assistant/chat', ['messages' => [['role' => 'user', 'content' => 'hi']]]);
    }

    public function test_an_overloaded_or_silent_model_falls_back_and_is_then_skipped(): void
    {
        foreach ([Http::response(['error' => ['message' => 'high demand']], 503), fn () => throw new \Illuminate\Http\Client\ConnectionException('timed out')] as $failure) {
            \Illuminate\Support\Facades\Cache::flush();
            Http::swap(new \Illuminate\Http\Client\Factory);
            Http::fake(fn ($r) => $r['model'] === 'test-model'
                ? (is_callable($failure) ? $failure() : $failure)
                : Http::response($this->text('from backup')));

            $this->ask()->assertOk()->assertJsonPath('reply', 'from backup');

            $asked = [];
            Http::swap(new \Illuminate\Http\Client\Factory);
            Http::fake(function ($r) use (&$asked) {
                $asked[] = $r['model'];

                return Http::response($this->text('quick'));
            });
            $this->ask()->assertOk();
            $this->assertSame(['test-backup'], $asked);
        }
    }

    public function test_a_rejected_key_is_not_retried_and_all_models_failing_says_busy(): void
    {
        Http::fake(['ai.test/*' => Http::sequence()->push([], 401)]);
        $this->ask()->assertStatus(502);
        Http::assertSentCount(1);

        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::fake(['ai.test/*' => Http::response([], 503)]);
        $this->ask()->assertStatus(502);
        Http::assertSentCount(2);
    }

    public function test_steps_are_logged_without_message_text(): void
    {
        $lines = [];
        \Illuminate\Support\Facades\Log::shouldReceive('channel')->with('assistant')->andReturnSelf();
        \Illuminate\Support\Facades\Log::shouldReceive('log')->andReturnUsing(function ($level, $line) use (&$lines) {
            $lines[] = $line;
        });
        Http::fake(['ai.test/*' => Http::response($this->text('SECRET-REPLY'))]);
        $this->ask()->assertOk();

        $all = implode("\n", $lines);
        foreach (['chat received', 'gemini ok', 'chat answered'] as $step) {
            $this->assertStringContainsString($step, $all);
        }
        $this->assertStringNotContainsString('SECRET-REPLY', $all);
        $this->assertStringNotContainsString('test-key', $all);
    }

    public function test_switched_off_the_assistant_is_gone(): void
    {
        config(['services.ai.enabled' => false]);

        $this->as($this->aina)->postJson('/api/assistant/chat', ['messages' => [['role' => 'user', 'content' => 'hi']]])->assertNotFound();
        $this->as($this->aina)->postJson('/api/assistant/confirm', ['token' => fake()->uuid()])->assertNotFound();
        $this->get('/user/dashboard')->assertOk()->assertDontSee('finz-assistant');
    }

    public function test_without_an_api_key_the_assistant_says_so(): void
    {
        config(['services.ai.key' => null]);

        $this->as($this->aina)->postJson('/api/assistant/chat', ['messages' => [['role' => 'user', 'content' => 'hi']]])->assertStatus(503);
    }
}
