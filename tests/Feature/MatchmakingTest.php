<?php

namespace Tests\Feature;

use App\Mail\BookingReminderMail;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/** Match recommendations, and reminders for players who joined someone else's match. */
class MatchmakingTest extends TestCase
{
    private User $host;
    private User $player;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->addDay()->setTime(10, 0));

        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]);
        Mail::fake();

        Facility::create(['facilityName' => 'Badminton Court 1', 'facilityType' => 'Badminton']);
        Facility::create(['facilityName' => 'Badminton Court 2', 'facilityType' => 'Badminton']);
        Facility::create(['facilityName' => 'Futsal Court', 'facilityType' => 'Futsal']);
        [$this->host, $this->player] = array_map(fn ($n) => User::create(['username' => $n, 'userFullName' => "$n name", 'userEmail' => "$n@example.test", 'password' => 'secret123']), ['host', 'player']);
    }

    /** A paid match hosted by $this->host. */
    private function match(string $title, int $hour, string $level = 'All Levels', array $courts = [1], int $inDays = 2): GameMatch
    {
        $bookings = collect($courts)->map(fn (int $id) => Booking::create([
            'userID' => $this->host->userID, 'facilityID' => $id, 'bookingDate' => now()->addDays($inDays)->toDateString(),
            'startTime' => "$hour:00:00", 'endTime' => ($hour + 1).':00:00', 'totalAmount' => 20, 'transactionID' => "TXN-$title",
            'paymentStatus' => 'Paid', 'bookingStatus' => 'Confirmed',
        ]));
        $match = GameMatch::create(['bookingID' => $bookings[0]->bookingID, 'hostUserID' => $this->host->userID, 'matchTitle' => $title,
            'skillLevel' => $level, 'requiredPlayers' => 4, 'description' => 'Bring a dark shirt.']);
        $bookings->each(fn (Booking $b) => $b->update(['matchID' => $match->matchID]));
        MatchParticipant::create(['matchID' => $match->matchID, 'userID' => $this->host->userID, 'paymentStatus' => 'Paid']);

        return $match;
    }

    private function prefer(array $sports, ?string $level, bool $on = true)
    {
        return $this->actingAs($this->player->fresh(), 'sanctum')->putJson('/api/profile/match-preferences', ['favouriteSports' => $sports, 'skillLevel' => $level, 'recommendMatches' => $on]);
    }

    private function recommended(): array
    {
        $r = $this->actingAs($this->player->fresh(), 'sanctum')->getJson('/api/matches')->assertOk();

        return [$r->json('recommendations'), collect($r->json('recommended'))->map(fn ($id) => GameMatch::find($id)->matchTitle)->all()];
    }

    public function test_recommendations_follow_sport_and_level_only(): void
    {
        $this->match('any level', 11);
        $this->match('mine', 12, 'Beginner');
        $this->match('too hard', 13, 'Advanced');
        $this->match('other sport', 14, 'Beginner', [3]);
        $this->match('mine later', 15, 'Beginner');

        $this->assertSame(['setup', []], $this->recommended()); // on by default, nothing chosen yet

        $this->prefer(['Badminton'], 'Beginner')->assertOk()->assertJsonPath('user.favouriteSports', ['Badminton'])->assertJsonPath('user.skillLevel', 'Beginner');
        $this->assertSame(['on', ['mine', 'mine later', 'any level']], $this->recommended());

        $this->prefer(['Futsal'], null);
        $this->assertSame(['on', ['other sport']], $this->recommended());
        $this->prefer([], 'Advanced');
        $this->assertSame(['on', ['too hard', 'any level']], $this->recommended());

        $this->prefer(['Badminton'], 'Beginner', false)->assertJsonPath('user.recommendMatches', false);
        $this->assertSame(['off', []], $this->recommended());
        $this->getJson('/api/matches')->assertJsonCount(5, 'matches'); // the lobby itself is unchanged
        $this->getJson('/api/matches?scope=mine')->assertJsonMissingPath('recommended');
    }

    public function test_joined_full_and_own_matches_are_not_recommended(): void
    {
        $joined = $this->match('joined', 11);
        $this->match('full', 12)->update(['currentPlayersCount' => 4]);
        $this->match('own', 13)->update(['hostUserID' => $this->player->userID]);
        $this->match('open', 14);
        $this->prefer(['Badminton'], null);
        $this->postJson("/api/matches/{$joined->matchID}/join")->assertOk();

        $this->assertSame(['on', ['open']], $this->recommended());
    }

    public function test_preferences_are_checked(): void
    {
        $this->prefer(['Chess'], null)->assertStatus(422);
        $this->prefer(['Badminton', 'Badminton'], null)->assertStatus(422);
        $this->prefer([], 'All Levels')->assertStatus(422);
        $this->app['auth']->forgetGuards();
        $this->putJson('/api/profile/match-preferences', [])->assertUnauthorized();
    }

    public function test_players_who_joined_are_reminded_once_at_24_and_2_hours(): void
    {
        $match = $this->match('Doubles', 11, courts: [1, 2]); // in 2 days at 11:00
        $this->actingAs($this->player, 'sanctum')->postJson("/api/matches/{$match->matchID}/join")->assertOk();
        $this->getJson("/api/matches/{$match->matchID}")->assertJsonPath('match.description', 'Bring a dark shirt.');
        $sent = fn () => Mail::sent(BookingReminderMail::class, fn ($m) => $m->user->userID === $this->player->userID)->count();
        $run = fn () => $this->artisan('finz:send-booking-reminders')->assertOk();

        $run();
        $this->assertSame(0, $sent());

        $this->travel(26)->hours(); // 23 hours before
        $run();
        $run();
        $this->assertSame(1, $sent());
        $this->assertContains('Game time soon', array_column($this->getJson('/api/notifications')->json('notifications'), 'title'));

        $this->travelTo(now()->addDay()->setTime(9, 5)); // under 2 hours before
        $run();
        $run();
        $this->assertSame(2, $sent());

        $mail = Mail::sent(BookingReminderMail::class, fn ($m) => $m->user->userID === $this->player->userID)->last();
        $html = $mail->render();
        foreach (['Doubles', 'Host Name', 'Badminton Court 1', 'Badminton Court 2', '/user/matches/'.$match->matchID] as $text) {
            $this->assertStringContainsString($text, $html);
        }
        $this->assertStringNotContainsString('BKG-', $html); // the host's booking, not theirs
        $this->assertStringNotContainsString('TXN-', $html);
        // the host still gets the normal booking reminder, once each
        $this->assertCount(2, Mail::sent(BookingReminderMail::class, fn ($m) => $m->user->userID === $this->host->userID && $m->joined === null));
    }

    public function test_no_reminder_after_leaving_cancelling_or_joining_late(): void
    {
        $left = $this->match('left', 11, inDays: 1);
        $cancelled = $this->match('cancelled', 11, courts: [2], inDays: 1);
        $late = $this->match('late', 11, courts: [3], inDays: 0); // starts in 1 hour
        $this->actingAs($this->player, 'sanctum');
        foreach ([$left, $cancelled, $late] as $m) {
            $this->postJson("/api/matches/{$m->matchID}/join")->assertOk();
        }
        $this->postJson("/api/matches/{$left->matchID}/leave")->assertOk();
        $cancelled->update(['matchStatus' => 'Cancelled']);

        $this->artisan('finz:send-booking-reminders')->assertOk();
        $this->travel(24)->hours();
        $this->artisan('finz:send-booking-reminders')->assertOk();
        Mail::assertNotSent(BookingReminderMail::class, fn ($m) => $m->user->userID === $this->player->userID);
    }
}
