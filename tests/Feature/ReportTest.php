<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\Payment;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Staff reports: past revenue, bookings, matches and vouchers for any dates. */
class ReportTest extends TestCase
{
    private User $staff;
    private User $aina;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-12-20 12:00:00');

        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]);

        Facility::create(['facilityName' => 'Badminton Court 1', 'facilityType' => 'Badminton']);
        Facility::create(['facilityName' => 'Futsal Court', 'facilityType' => 'Futsal']);
        [$this->staff, $this->aina] = array_map(fn ($n) => User::create(['username' => $n, 'userFullName' => ucfirst($n), 'userEmail' => "$n@example.test", 'password' => 'secret123']), ['staff', 'aina']);
        $this->staff->forceFill(['userRole' => 'Admin'])->save();
    }

    private function booking(string $date, float $amount, array $change = [], array $payment = ['paymentMethod' => 'card']): Booking
    {
        $txn = 'TXN-'.(Booking::count() + 1);
        $b = Booking::create(['userID' => $this->aina->userID, 'facilityID' => 1, 'bookingDate' => $date, 'startTime' => '10:00:00', 'endTime' => '11:00:00',
            'totalAmount' => $amount, 'transactionID' => $txn, 'paymentStatus' => 'Paid', 'bookingStatus' => 'Confirmed']);
        $b->forceFill($change)->save();
        Payment::create(['userID' => $this->aina->userID, 'transactionID' => $txn, 'purpose' => 'Booking', 'amount' => $amount, 'status' => 'Paid', 'paidAt' => now()] + $payment);

        return $b;
    }

    private function report(string $path = '', string $from = '2026-11-01', string $to = '2026-11-30')
    {
        return $this->actingAs($this->staff, 'sanctum')->getJson("/api/admin/reports$path".(str_contains($path, '?') ? '&' : '?')."from=$from&to=$to");
    }

    private function sampleNovember(): void
    {
        $this->booking('2026-10-31', 500); // the day before
        $this->booking('2026-11-01', 20);
        $this->booking('2026-11-30', 100, ['facilityID' => 2], ['paymentMethod' => 'fpx']);
        $this->booking('2026-11-30', 30, ['source' => 'Counter'], ['gateway' => 'Counter', 'providerRef' => 'Cash']);
        $this->booking('2026-11-10', 40, ['paymentStatus' => 'Refunded', 'bookingStatus' => 'Cancelled']); // record from when refunds existed
        $this->booking('2026-11-11', 25, ['bookingStatus' => 'Cancelled', 'cancelReason' => 'Leaking roof']); // non-refundable: still revenue
        $this->booking('2026-11-12', 60, ['paymentStatus' => 'Pending', 'bookingStatus' => 'Cancelled'], ['status' => 'Expired']); // checkout never finished
        $this->booking('2026-11-13', 999, [], ['isSimulated' => true]); // old test payment
        $this->booking('2026-12-01', 500); // the day after
    }

    public function test_totals_and_breakdowns_cover_exactly_the_chosen_dates(): void
    {
        $this->sampleNovember();
        $r = $this->report()->assertOk()->json();

        $this->assertEquals(['revenue' => 175, 'bookings' => 4, 'cancelled' => 1, 'cancelledPaid' => 25, 'matches' => 0, 'vouchersExchanged' => 0, 'vouchersCollected' => 0], $r['totals']);
        $this->assertEquals([['name' => 'Futsal', 'bookings' => 1, 'revenue' => 100], ['name' => 'Badminton', 'bookings' => 3, 'revenue' => 75]], $r['bySport']);
        $this->assertSame(['Futsal Court', 'Badminton Court 1'], array_column($r['byCourt'], 'name'));
        $this->assertSame(['Online Banking (FPX)', 'Card (Stripe)', 'Counter (Cash)'], array_column($r['byMethod'], 'name'));
        $this->assertEquals([['name' => 'Online', 'bookings' => 3, 'revenue' => 145], ['name' => 'Walk-in', 'bookings' => 1, 'revenue' => 30]], $r['bySource']);
        foreach (['bySport', 'byCourt', 'byMethod', 'bySource'] as $key) {
            $this->assertEquals(175, array_sum(array_column($r[$key], 'revenue')), $key);
        }
        $this->assertSame('day', $r['chart']['by']);
        $this->assertCount(30, $r['chart']['bars']);
        $this->assertEquals([20, 130], [$r['chart']['bars'][0]['revenue'], $r['chart']['bars'][29]['revenue']]);

        // a long range has one bar a month, also for the months without bookings
        $year = $this->report('', '2026-01-15', '2026-12-31')->assertOk()->json();
        $this->assertSame(['month', 12], [$year['chart']['by'], count($year['chart']['bars'])]);
        $this->assertEquals([0, 500, 175, 500], array_column(array_slice($year['chart']['bars'], 8), 'revenue'));
        $this->assertEquals(1175, $year['totals']['revenue']);

        // the Overview agrees, and leaves out the test payment too
        $overview = $this->getJson('/api/admin/overview')->assertOk()->json();
        $this->assertEquals([1175, 175], [$overview['stats']['revenueTotal'], $overview['stats']['revenueLastMonth']]);
    }

    public function test_booking_records_filter_page_and_export(): void
    {
        $this->sampleNovember();
        $all = $this->report('/bookings')->assertOk()->assertJsonPath('total', 6)->json('rows');
        $this->assertSame('Leaking roof', collect($all)->where('paymentStatus', 'Paid')->firstWhere('bookingStatus', 'Cancelled')['cancelReason']);
        $this->assertSame('Counter (Cash)', $all[0]['method']);
        foreach (['paid' => 4, 'cancelled' => 1, 'unpaid' => 1] as $status => $n) {
            $this->report("/bookings?status=$status")->assertJsonPath('total', $n)->assertJsonCount($n, 'rows');
        }

        foreach (range(1, 24) as $i) {
            $this->booking('2026-11-20', 1);
        }
        $this->report('/bookings')->assertJsonPath('pages', 2)->assertJsonCount(25, 'rows');
        $second = $this->report('/bookings?page=2')->assertJsonCount(5, 'rows')->json('rows');
        $this->assertSame('Nov 01, 2026', end($second)['date']);
        $this->report('/bookings?all=1')->assertJsonCount(30, 'rows');
    }

    public function test_the_bookings_page_total_counts_more_than_the_listed_rows(): void
    {
        foreach (range(1, 205) as $i) {
            Booking::create(['userID' => $this->aina->userID, 'facilityID' => 1, 'bookingDate' => '2026-11-05', 'startTime' => '10:00:00', 'endTime' => '11:00:00', 'totalAmount' => 10, 'paymentStatus' => 'Paid', 'bookingStatus' => 'Confirmed']);
        }
        $r = $this->actingAs($this->staff, 'sanctum')->getJson('/api/admin/bookings?when=past')->assertOk()->assertJsonCount(200, 'bookings')->json();
        $this->assertEquals([205, 2050], [$r['total'], $r['paid']]);
    }

    public function test_match_and_voucher_records(): void
    {
        foreach (['2026-11-15' => 'Smash', '2026-12-15' => 'Later'] as $date => $title) {
            $b = $this->booking($date, 20);
            $m = GameMatch::create(['bookingID' => $b->bookingID, 'hostUserID' => $this->aina->userID, 'matchTitle' => $title, 'requiredPlayers' => 4, 'currentPlayersCount' => 3]);
            $b->update(['matchID' => $m->matchID]);
        }
        $this->report('/matches')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('rows.0.title', 'Smash')->assertJsonPath('rows.0.status', 'Completed')->assertJsonPath('rows.0.joined', 3);

        $reward = Reward::create(['rewardName' => 'Iced Milo', 'description' => 'Cold', 'category' => 'Food & Beverage', 'pointsRequired' => 50]);
        $voucher = fn (string $code, string $made, ?string $collected) => RewardRedemption::create(['userID' => $this->aina->userID, 'rewardID' => $reward->rewardID, 'pointsSpent' => 50, 'voucherCode' => $code, 'expiresAt' => '2027-01-01'])
            ->forceFill(['dateAdded' => $made, 'status' => $collected ? 'Claimed' : 'Active', 'claimedAt' => $collected])->save();
        $voucher('FZ-AAAA-0001', '2026-10-30 09:00', '2026-11-01 00:30'); // collected in November
        $voucher('FZ-AAAA-0002', '2026-11-30 23:30', null);               // exchanged in November
        $voucher('FZ-AAAA-0003', '2026-12-01 00:10', null);
        $rows = $this->report('/vouchers')->assertOk()->assertJsonPath('total', 2)->json('rows');
        $this->assertSame(['FZ-AAAA-0002', 'FZ-AAAA-0001'], array_column($rows, 'code'));
        $this->assertSame([1, 1, 1], array_values(array_intersect_key($this->report()->json('totals'), array_flip(['matches', 'vouchersExchanged', 'vouchersCollected']))));
    }

    public function test_pdf_bad_dates_and_members_are_handled(): void
    {
        $this->sampleNovember();
        foreach (['en', 'ms'] as $locale) {
            $pdf = $this->actingAs($this->staff, 'sanctum')->withHeader('X-Locale', $locale)->get('/api/admin/reports/pdf?from=2026-11-01&to=2026-11-30')->assertOk()->assertHeader('content-type', 'application/pdf');
            $this->assertStringStartsWith('%PDF', $pdf->getContent());
        }
        $this->get('/api/admin/reports/pdf?from=2027-01-01&to=2027-01-01')->assertOk(); // nothing in it

        $this->report('', '2026-11-30', '2026-11-01')->assertStatus(422);
        $this->report('', '30/11/2026', '2026-11-30')->assertStatus(422);
        $this->report('', '2010-01-01', '2026-11-30')->assertStatus(422);
        $this->report('/bookings?status=refunded')->assertStatus(422);
        $this->report('/payments')->assertNotFound();

        foreach (['', '/pdf', '/bookings', '/vouchers'] as $path) {
            $this->actingAs($this->aina, 'sanctum')->getJson("/api/admin/reports$path?from=2026-11-01&to=2026-11-30")->assertForbidden();
        }
    }
}
