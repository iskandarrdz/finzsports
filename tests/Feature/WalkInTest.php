<?php

namespace Tests\Feature;

use App\Mail\BookingReceiptMail;
use App\Mail\BookingReminderMail;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\Payment;
use App\Models\PricingRule;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/** Walk-in bookings at the counter, for members and for guests without an account. */
class WalkInTest extends TestCase
{
    private User $staff;
    private User $aina;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->addDay()->setTime(10, 20));

        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]);
        Mail::fake();

        Facility::create(['facilityName' => 'Badminton Court 1', 'facilityType' => 'Badminton']);
        foreach (['Mon-Thu', 'Fri-Sat', 'Sun', 'PH'] as $group) {
            PricingRule::create(['facilityType' => 'Badminton', 'dayGroup' => $group, 'startTime' => '08:00:00', 'endTime' => '23:00:00', 'hourlyRate' => 20]);
        }
        [$this->staff, $this->aina] = array_map(fn ($n) => User::create(['username' => $n, 'userFullName' => ucfirst($n), 'userEmail' => "$n@example.test", 'password' => 'secret123']), ['staff', 'aina']);
        $this->staff->forceFill(['userRole' => 'Admin'])->save();
    }

    private function walkIn(array $who, int $hour = 11)
    {
        return $this->actingAs($this->staff, 'sanctum')->postJson('/api/admin/bookings', $who + [
            'facilityIDs' => [1], 'date' => now()->toDateString(), 'startHour' => $hour, 'duration' => 1, 'method' => 'Cash',
        ]);
    }

    public function test_a_guest_needs_only_a_name(): void
    {
        $this->walkIn(['guest' => ['name' => 'Pak Ali', 'phone' => null, 'email' => null]])->assertCreated();

        $b = Booking::first();
        $this->assertSame([null, 'Pak Ali', 'Paid', 'Confirmed'], [$b->userID, $b->guestName, $b->paymentStatus, $b->bookingStatus]);
        $this->assertSame('Paid', Payment::first()->status);
        $this->assertSame(2, User::count()); // no account was made
        $this->assertSame([0, 0], User::all()->map(fn ($u) => (int) $u->rewardPoints)->all());
        Mail::assertNothingSent();

        // the court is taken, and staff see the guest everywhere
        $this->walkIn(['guest' => ['name' => 'Someone Else']])->assertStatus(422);
        $this->getJson('/api/admin/schedule?date='.$b->bookingDate)->assertJsonPath('bookings.0.member', 'Pak Ali')->assertJsonPath('bookings.0.isGuest', true);
        $this->getJson('/api/admin/bookings?q=pak')->assertJsonPath('total', 1)->assertJsonPath('bookings.0.hasReceipt', true);
        $this->getJson('/api/admin/overview')->assertOk()->assertJsonPath('stats.revenueTotal', 20);
        $this->getJson('/api/admin/users')->assertOk()->assertJsonCount(2, 'users');

        $this->postJson("/api/admin/bookings/{$b->bookingID}/check-in")->assertOk()->assertJsonPath('message', 'Pak Ali checked in for Badminton Court 1.');
    }

    public function test_receipts_can_be_printed_by_staff_only(): void
    {
        $txn = $this->walkIn(['guest' => ['name' => 'Pak Ali']])->json('txnID');
        $this->assertStringStartsWith('%PDF', $this->get("/api/admin/receipts/$txn")->assertOk()->getContent());
        $this->get('/api/admin/receipts/TXN-0')->assertNotFound();

        $this->actingAs($this->aina, 'sanctum');
        $this->getJson("/api/admin/receipts/$txn")->assertForbidden();
        $this->getJson("/api/receipts/$txn")->assertNotFound();
    }

    public function test_a_guest_email_gets_the_receipt_and_reminder(): void
    {
        $this->walkIn(['guest' => ['name' => 'Siti', 'email' => 'siti@example.test']], 20)->assertCreated();
        Mail::assertSent(BookingReceiptMail::class, function (BookingReceiptMail $m) {
            $html = $m->render();
            $this->assertStringContainsString('Siti', $html);
            $this->assertStringNotContainsString('my-bookings', $html);
            $this->assertStringNotContainsString('Reward points', $html);

            return $m->hasTo('siti@example.test');
        });

        $this->travelTo(now()->setTime(18, 30));
        Artisan::call('finz:send-booking-reminders');
        Mail::assertSent(BookingReminderMail::class, function (BookingReminderMail $m) {
            $this->assertStringNotContainsString('my-bookings', $m->render());

            return $m->hasTo('siti@example.test');
        });
    }

    public function test_a_guest_without_email_is_skipped_by_reminders(): void
    {
        $this->walkIn(['guest' => ['name' => 'Pak Ali']], 20)->assertCreated();
        $this->travelTo(now()->setTime(18, 30));
        Artisan::call('finz:send-booking-reminders');
        Mail::assertNothingSent();
    }

    public function test_a_cancelled_booking_is_never_refunded(): void
    {
        $this->walkIn(['guest' => ['name' => 'Pak Ali']])->assertCreated();
        $this->postJson('/api/admin/bookings/1/cancel', ['reason' => 'Court maintenance', 'refund' => true]) // an old page may still ask for one
            ->assertOk()->assertJsonPath('message', 'Booking cancelled. The court is free again.');
        $this->assertSame(['Paid', 'Cancelled'], [Booking::first()->paymentStatus, Booking::first()->bookingStatus]);
        $this->getJson('/api/admin/overview')->assertJsonPath('stats.revenueTotal', 20); // the money was kept
        $this->getJson('/api/admin/schedule?date='.now()->toDateString())->assertJsonPath('summary.revenue', 20)->assertJsonCount(0, 'bookings');
        $this->walkIn(['guest' => ['name' => 'Next Guest']])->assertCreated();
    }

    public function test_members_still_earn_points_and_get_the_receipt(): void
    {
        $this->walkIn(['userID' => $this->aina->userID])->assertCreated();
        $this->assertSame(20, $this->aina->fresh()->rewardPoints);
        $this->assertFalse(Booking::first()->isGuest());
        Mail::assertSent(BookingReceiptMail::class, fn ($m) => $m->hasTo('aina@example.test') && str_contains($m->render(), 'my-bookings'));

        $this->postJson('/api/admin/bookings/1/cancel', ['reason' => 'Leaking roof'])->assertOk();
        $this->assertSame(20, $this->aina->fresh()->rewardPoints);
        $note = collect($this->actingAs($this->aina, 'sanctum')->getJson('/api/notifications')->json('notifications'))->firstWhere('title', 'Booking cancelled');
        $this->assertStringContainsString('cancelled by the sport centre. Reason: Leaking roof', $note['message']);
    }

    public function test_someone_must_be_named(): void
    {
        $this->walkIn([])->assertStatus(422);
        $this->walkIn(['guest' => ['name' => '']])->assertStatus(422)->assertJsonValidationErrors('guest.name');
        $this->walkIn(['guest' => ['name' => 'Ali', 'email' => 'nope']])->assertStatus(422)->assertJsonValidationErrors('guest.email');
        $this->walkIn(['userID' => 999])->assertStatus(422);
        $this->assertSame(0, Booking::count());
    }
}
