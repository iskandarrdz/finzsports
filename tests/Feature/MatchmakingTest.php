<?php

namespace Tests\Feature;

use App\Mail\BookingReminderMail;
use App\Mail\MatchAlertMail;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/** Matches that fit a member's sports and levels, and reminders for players who joined someone else's match. */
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

    private function prefer(array $change)
    {
        return $this->actingAs($this->player->fresh(), 'sanctum')->putJson('/api/profile/match-preferences', $change);
    }

    /** Titles of the lobby cards marked "Fits your sport and skill". */
    private function marked(): array
    {
        return collect($this->actingAs($this->player->fresh(), 'sanctum')->getJson('/api/matches')->assertOk()->json('matches'))->where('fitsYou', true)->pluck('title')->all();
    }

    public function test_lobby_marks_matches_that_fit_sport_and_level(): void
    {
        $this->match('any level', 11);
        $this->match('mine', 12, 'Beginner');
        $this->match('too hard', 13, 'Advanced');
        $this->match('other sport', 14, 'Beginner', [3]);
        $this->match('own', 15, 'Beginner')->update(['hostUserID' => $this->player->userID]);

        $this->assertSame([], $this->marked()); // no sport chosen yet
        $this->prefer(['sportLevels' => ['Badminton' => 'Beginner']])->assertOk()->assertJsonPath('user.sportLevels', ['Badminton' => 'Beginner']);
        $this->assertSame(['any level', 'mine'], $this->marked());

        // a different level in each sport
        $this->prefer(['sportLevels' => ['Badminton' => 'Advanced', 'Futsal' => 'Beginner']]);
        $this->assertSame(['any level', 'too hard', 'other sport'], $this->marked());
        $this->prefer(['sportLevels' => ['Futsal' => 'Advanced']]);
        $this->assertSame([], $this->marked());

        // preferences saved before there was a level per sport
        $this->player->fresh()->forceFill(['sportLevels' => null, 'favouriteSports' => ['Badminton'], 'skillLevel' => 'Beginner', 'recommendMatches' => false])->save();
        $this->assertSame(['any level', 'mine'], $this->marked());

        // the email switch changes neither the marks nor the saved sports
        $this->prefer(['emailNewMatches' => true]);
        $this->prefer(['emailNewMatches' => false])->assertJsonPath('user.sportLevels', ['Badminton' => 'Beginner']);
        $this->assertSame(['any level', 'mine'], $this->marked());
        $this->getJson('/api/matches')->assertJsonCount(5, 'matches');
    }

    public function test_preferences_are_checked(): void
    {
        $this->prefer(['sportLevels' => ['Chess' => 'Beginner']])->assertStatus(422);
        $this->prefer(['sportLevels' => ['Badminton' => 'All Levels']])->assertStatus(422);
        $this->prefer(['sportLevels' => ['Badminton' => null]])->assertStatus(422);
        $this->prefer(['sportLevels' => []])->assertOk()->assertJsonPath('user.sportLevels', []);
        $this->assertSame([], $this->marked());
        $this->app['auth']->forgetGuards();
        $this->putJson('/api/profile/match-preferences', [])->assertUnauthorized();
    }

    /** The host's payment going through is what opens a match. */
    private function opens(string $title, int $hour, string $level, array $courts = [1]): GameMatch
    {
        $match = $this->match($title, $hour, $level, $courts);
        Payment::create(['userID' => $this->host->userID, 'transactionID' => "TXN-$title", 'purpose' => 'Match', 'amount' => 20, 'currency' => 'myr', 'status' => 'Paid', 'paidAt' => now()]);

        return $match;
    }

    private function alerts(): array
    {
        $this->artisan('finz:send-match-alerts')->assertOk();
        $this->artisan('finz:send-match-alerts')->assertOk(); // a second run never repeats it

        return Mail::sent(MatchAlertMail::class)->map(fn ($m) => [$m->user->username, $m->matches->pluck('matchTitle')->all()])->values()->all();
    }

    public function test_new_matches_are_emailed_when_sport_and_level_both_fit(): void
    {
        $this->player->forceFill(['email_verified_at' => now()])->save();
        $this->prefer(['sportLevels' => ['Badminton' => 'Intermediate', 'Futsal' => 'Beginner']]);
        $this->opens('before', 9, 'Intermediate');
        $this->travel(1)->minutes();
        $this->assertSame([], $this->alerts()); // off by default

        $this->prefer(['emailNewMatches' => true])->assertJsonPath('user.emailNewMatches', true);
        $this->travel(1)->minutes();
        $this->assertSame([], $this->alerts()); // opened before the switch was turned on

        $this->opens('wrong level', 11, 'Beginner');
        $this->opens('wrong futsal level', 12, 'Intermediate', [3]);
        $this->assertSame([], $this->alerts());

        $this->opens('fits', 13, 'Intermediate', [1, 2]);
        $this->opens('futsal fits', 14, 'Beginner', [3]);
        $this->assertSame([['player', ['fits', 'futsal fits']]], $this->alerts());
        $html = Mail::sent(MatchAlertMail::class)->first()->render();
        foreach (['Host Name', 'Badminton Court 1, Badminton Court 2', '/user/matches/', 'Bring a dark shirt.', '#match-preferences'] as $text) {
            $this->assertStringContainsString($text, $html);
        }

        // at most one a day: the next ones wait and come together
        $this->travel(1)->hours();
        $this->opens('later', 15, 'All Levels');
        $this->assertCount(1, $this->alerts());
        $titles = collect($this->actingAs($this->player->fresh(), 'sanctum')->getJson('/api/notifications')->json('notifications'))->where('title', 'New match for you');
        $this->assertCount(3, $titles); // but the app shows them at once
        $this->travel(23)->hours();
        $this->assertSame(['player', ['later']], $this->alerts()[1]);
    }

    public function test_no_alert_when_off_unverified_own_joined_or_full(): void
    {
        $this->prefer(['sportLevels' => ['Badminton' => 'Beginner'], 'emailNewMatches' => true]);
        $this->travel(1)->minutes();
        $this->opens('one', 11, 'Beginner');
        $this->assertSame([], $this->alerts()); // email not verified

        $this->player->fresh()->forceFill(['email_verified_at' => now()])->save();
        $this->prefer(['emailNewMatches' => false]);
        $this->assertSame([], $this->alerts()); // switched off

        $this->prefer(['emailNewMatches' => true]);
        $this->travel(1)->minutes();
        $this->opens('full', 16, 'Beginner')->update(['currentPlayersCount' => 4]);
        $this->opens('own', 12, 'Beginner')->update(['hostUserID' => $this->player->userID]);
        $joined = $this->opens('joined', 13, 'Beginner');
        $this->postJson("/api/matches/{$joined->matchID}/join")->assertOk();
        $this->opens('cancelled', 14, 'Beginner')->update(['matchStatus' => 'Cancelled']);
        $this->match('unpaid', 15, 'Beginner')->booking->update(['paymentStatus' => 'Pending', 'bookingStatus' => 'Pending']);
        $this->assertSame([], $this->alerts());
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
