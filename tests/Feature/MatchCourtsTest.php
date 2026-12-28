<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\Payment;
use App\Models\PricingRule;
use App\Models\User;
use App\Services\ReceiptService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Stripe\ApiRequestor;
use Tests\Support\FakeStripe;
use Tests\TestCase;

/** A social match hosted on more than one court. */
class MatchCourtsTest extends TestCase
{
    private FakeStripe $stripe;
    private User $host;
    private User $player;
    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();

        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]);
        Mail::fake();
        ApiRequestor::setHttpClient($this->stripe = new FakeStripe);

        foreach ([1, 2, 3] as $n) {
            Facility::create(['facilityName' => "Badminton Court $n", 'facilityType' => 'Badminton']);
        }
        Facility::create(['facilityName' => 'Futsal Court', 'facilityType' => 'Futsal']);
        foreach (['Mon-Thu', 'Fri-Sat', 'Sun', 'PH'] as $group) {
            PricingRule::create(['facilityType' => 'Badminton', 'dayGroup' => $group, 'startTime' => '08:00:00', 'endTime' => '23:00:00', 'hourlyRate' => 20]);
        }
        [$this->host, $this->player, $this->staff] = array_map(function ($name) {
            $user = User::create(['username' => $name, 'userFullName' => ucfirst($name), 'userEmail' => "$name@example.test", 'password' => 'secret123']);
            $user->forceFill(['email_verified_at' => now()] + ($name === 'staff' ? ['userRole' => 'Admin'] : []))->save();

            return $user;
        }, ['host', 'player', 'staff']);
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(null);
        parent::tearDown();
    }

    private function as(User $user): static
    {
        return $this->actingAs($user, 'sanctum');
    }

    private function host(array $courts)
    {
        return $this->as($this->host)->postJson('/api/matches', $courts + [
            'date' => now()->addDays(3)->toDateString(), 'startHour' => 20, 'duration' => 2,
            'title' => 'Doubles Night', 'skillLevel' => 'Beginner', 'requiredPlayers' => 8,
        ]);
    }

    private function hostAndPay(array $ids): void
    {
        $this->host(['facilityIDs' => $ids])->assertCreated();
        $this->stripe->finish('cs_test_1', 'succeeded');
        $this->postJson('/api/payments/confirm', ['sessionId' => 'cs_test_1'])->assertOk();
    }

    public function test_one_match_and_one_payment_cover_every_court(): void
    {
        $this->host(['facilityIDs' => [1, 2]])->assertCreated()->assertJsonPath('total', 80);
        $this->assertSame([1, 2, 1], [GameMatch::count(), Booking::where('matchID', 1)->count(), Payment::count()]);
        $this->assertCount(2, $this->stripe->created[0]['line_items']);
        $this->assertSame(10.0, GameMatch::first()->costPerPlayer);
        $this->getJson('/api/matches')->assertJsonCount(0, 'matches'); // not paid yet

        $this->stripe->finish('cs_test_1', 'succeeded');
        $this->postJson('/api/payments/confirm', ['sessionId' => 'cs_test_1'])->assertJsonPath('payment.matchID', 1);
        $this->assertSame(80, (int) $this->host->fresh()->rewardPoints);

        $this->as($this->player)->getJson('/api/matches')->assertJsonCount(1, 'matches')
            ->assertJsonPath('matches.0.facility', 'Badminton Court 1, Badminton Court 2')
            ->assertJsonPath('matches.0.courtCount', 2)->assertJsonPath('matches.0.courtTotal', '80.00');
        $this->postJson('/api/matches/1/join')->assertOk();
        $this->assertStringContainsString('Badminton Court 1, Badminton Court 2', $this->getJson('/api/notifications')->json('notifications.0.message'));

        // both courts show as the match everywhere
        $this->as($this->host);
        $this->assertSame(['Match', 'Match'], array_column($this->getJson('/api/bookings')->json('bookings'), 'type'));
        $this->assertSame([1, 1], array_column($this->getJson('/api/dashboard')->assertOk()->json('upcoming'), 'matchID'));
        [$user, $receipt] = ReceiptService::withContact(Payment::first()->transactionID);
        $this->assertSame(['Doubles Night', 2, 80.0], [$receipt['matchTitle'], count($receipt['items']), $receipt['total']]);
        $this->assertStringStartsWith('%PDF', ReceiptService::pdf($user, $receipt)->output());
    }

    public function test_all_or_nothing_when_a_court_is_taken(): void
    {
        $this->hostAndPay([2]);
        $this->host(['facilityIDs' => [1, 2]])->assertStatus(422);
        $this->assertSame([1, 1], [GameMatch::count(), Booking::count()]);

        foreach ([[], [1, 1], [1, 4], [99]] as $bad) { // none, twice the same, two sports, unknown
            $this->host(['facilityIDs' => $bad])->assertStatus(422);
        }
        $this->host([])->assertStatus(422);
        $this->host(['facilityID' => 1])->assertCreated(); // pages opened before the update still send one court
    }

    public function test_unpaid_match_frees_every_court(): void
    {
        $this->host(['facilityIDs' => [1, 2, 3]])->assertCreated();
        $this->postJson('/api/payments/cancel', ['sessionId' => 'cs_test_1'])->assertOk();

        $this->assertSame(3, Booking::where('bookingStatus', 'Cancelled')->count());
        $this->assertSame('Cancelled', GameMatch::first()->matchStatus);
        $this->host(['facilityIDs' => [1, 2, 3]])->assertCreated();
    }

    public function test_match_goes_on_until_staff_cancel_its_last_court(): void
    {
        $this->hostAndPay([1, 2]);
        $cancel = fn (int $id) => $this->as($this->staff)->postJson("/api/admin/bookings/$id/cancel", ['reason' => 'Leaking roof'])->assertOk();
        $this->as($this->staff)->getJson('/api/admin/bookings')->assertJsonPath('bookings.0.matchHasOtherCourts', true);

        $cancel(1); // the main court
        $this->as($this->player)->getJson('/api/matches')->assertJsonPath('matches.0.facility', 'Badminton Court 2')->assertJsonPath('matches.0.courtTotal', '40.00');
        $this->postJson('/api/matches/1/join')->assertOk();
        $this->assertSame(80, (int) $this->host->fresh()->rewardPoints); // no refund, so the points stay
        $this->as($this->staff)->getJson('/api/admin/bookings')->assertJsonPath('bookings.0.matchHasOtherCourts', false);

        $cancel(2);
        $this->assertSame('Cancelled', GameMatch::first()->matchStatus);
        $this->as($this->player)->getJson('/api/matches')->assertJsonCount(0, 'matches');
    }

    public function test_matches_from_before_the_update_are_linked(): void
    {
        $this->hostAndPay([1]);
        DB::connection('mongodb')->getDatabase()->selectCollection('bookings')->updateMany([], ['$unset' => ['matchID' => '']]);
        $migration = require database_path('migrations/2026_12_28_100000_link_match_courts.php');
        $migration->up();
        $migration->up(); // safe to repeat

        $this->assertSame(1, Booking::first()->matchID);
        $this->as($this->player)->getJson('/api/matches/1')->assertOk()->assertJsonPath('match.facility', 'Badminton Court 1');
        $this->as($this->host)->getJson('/api/bookings')->assertJsonPath('bookings.0.type', 'Match');
    }
}
