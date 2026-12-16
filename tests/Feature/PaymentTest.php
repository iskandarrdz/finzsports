<?php

namespace Tests\Feature;

use App\Mail\BookingReceiptMail;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\Payment;
use App\Models\PricingRule;
use App\Models\User;
use App\Services\PaymentService;
use App\Services\ReceiptService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Stripe\ApiRequestor;
use Tests\Support\FakeStripe;
use Tests\TestCase;

/** Card and FPX checkouts through the real PaymentService; only Stripe's HTTP API is faked. */
class PaymentTest extends TestCase
{
    private const FPX = ['type' => 'fpx', 'fpx' => ['bank' => 'maybank2u', 'transaction_id' => '2612170001234', 'account_holder_type' => 'individual']];

    private FakeStripe $stripe;
    private User $aina;
    private User $ben;

    protected function setUp(): void
    {
        parent::setUp();

        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]);
        Mail::fake();
        ApiRequestor::setHttpClient($this->stripe = new FakeStripe);

        Facility::create(['facilityName' => 'Badminton Court 1', 'facilityType' => 'Badminton']);
        foreach (['Mon-Thu', 'Fri-Sat', 'Sun', 'PH'] as $group) {
            PricingRule::create(['facilityType' => 'Badminton', 'dayGroup' => $group, 'startTime' => '08:00:00', 'endTime' => '23:00:00', 'hourlyRate' => 20]);
        }
        [$this->aina, $this->ben] = array_map(function ($name) {
            $user = User::create(['username' => $name, 'userFullName' => ucfirst($name), 'userEmail' => "$name@example.test", 'password' => 'secret123']);
            $user->forceFill(['email_verified_at' => now()])->save();

            return $user;
        }, ['aina', 'ben']);
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(null);
        parent::tearDown();
    }

    private function as(User $user): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($user->createToken('test')->plainTextToken);
    }

    private function book(User $user, ?string $method = 'fpx')
    {
        return $this->as($user)->postJson('/api/bookings', array_filter([
            'facilityIDs' => [1], 'date' => now()->addDays(3)->toDateString(), 'startHour' => 20, 'duration' => 2, 'paymentMethod' => $method,
        ]));
    }

    private function confirm(User $user, string $session)
    {
        return $this->as($user)->postJson('/api/payments/confirm', ['sessionId' => $session]);
    }

    public function test_fpx_booking_is_paid_and_shows_the_bank_details(): void
    {
        $this->book($this->aina)->assertCreated()->assertJsonPath('checkoutUrl', 'https://checkout.test/cs_test_1');
        $this->assertSame(['fpx'], $this->stripe->created[0]['allowed_payment_method_types']);
        $this->assertSame('Pending', Booking::first()->bookingStatus);

        $this->stripe->finish('cs_test_1', 'succeeded', self::FPX);
        $this->confirm($this->aina, 'cs_test_1')->assertOk()
            ->assertJsonPath('payment.status', 'Paid')
            ->assertJsonPath('payment.method', 'Online Banking (FPX)')
            ->assertJsonPath('payment.bank', 'Maybank2U')
            ->assertJsonPath('payment.bankReference', '2612170001234')
            ->assertJsonPath('payment.amount', '40.00');

        $this->assertSame('Confirmed', Booking::first()->bookingStatus);
        $this->assertSame(40, $this->aina->fresh()->rewardPoints);
        Mail::assertSent(BookingReceiptMail::class, 1);

        $receipt = ReceiptService::forTransaction($this->aina, Payment::first()->transactionID);
        $this->assertSame('Online Banking (FPX), Maybank2U', $receipt['method']);
        $this->assertSame('2612170001234', $receipt['reference']);
        $this->assertStringStartsWith('%PDF', ReceiptService::pdf($this->aina, $receipt)->output());
    }

    public function test_card_is_the_default_and_confirming_twice_counts_once(): void
    {
        $this->book($this->aina, null)->assertCreated();
        $this->assertSame(['card'], $this->stripe->created[0]['allowed_payment_method_types']);

        $this->stripe->finish('cs_test_1', 'succeeded');
        $this->confirm($this->aina, 'cs_test_1')->assertJsonPath('payment.method', 'Card (Stripe)')->assertJsonPath('payment.bank', null);
        $this->confirm($this->aina, 'cs_test_1')->assertOk();

        $this->assertSame(40, $this->aina->fresh()->rewardPoints);
        Mail::assertSent(BookingReceiptMail::class, 1);
    }

    public function test_duitnow_is_gone(): void
    {
        $this->book($this->aina, 'duitnow')->assertStatus(422)->assertJsonValidationErrors('paymentMethod');
        $this->assertFalse(collect(app('router')->getRoutes())->contains(fn ($r) => str_contains($r->uri(), 'duitnow')));
    }

    public function test_fpx_not_enabled_in_stripe_gives_a_clear_message_and_frees_the_court(): void
    {
        $this->stripe->fpxEnabled = false;
        $this->book($this->aina)->assertStatus(502)->assertJsonPath('message', 'Online banking (FPX) is unavailable right now. Please pay by card.');
        $this->assertSame(0, Booking::count());

        $this->book($this->aina, 'card')->assertCreated();
    }

    public function test_a_host_can_pay_for_a_match_by_fpx(): void
    {
        $this->as($this->aina)->postJson('/api/matches', [
            'facilityID' => 1, 'date' => now()->addDays(3)->toDateString(), 'startHour' => 20, 'duration' => 1,
            'title' => 'Friday smash', 'skillLevel' => 'Beginner', 'requiredPlayers' => 4, 'paymentMethod' => 'fpx',
        ])->assertCreated();
        $this->assertSame(['fpx'], $this->stripe->created[0]['allowed_payment_method_types']);

        $this->stripe->finish('cs_test_1', 'succeeded', self::FPX);
        $this->confirm($this->aina, 'cs_test_1')->assertJsonPath('payment.purpose', 'Match')->assertJsonPath('payment.matchID', 1);
        $this->assertSame('Open', GameMatch::first()->matchStatus);
    }

    public function test_a_transfer_still_at_the_bank_keeps_the_court_until_it_is_settled(): void
    {
        $this->book($this->aina);
        $this->stripe->finish('cs_test_1', 'processing');
        $this->as($this->aina)->postJson('/api/payments/cancel', ['sessionId' => 'cs_test_1'])->assertJsonPath('payment.status', 'Pending');

        $this->travel(40)->minutes(); // past the normal hold
        $this->book($this->ben)->assertStatus(422);

        $this->stripe->finish('cs_test_1', 'requires_payment_method'); // the bank refused it
        app(PaymentService::class)->syncPending();
        $this->assertSame('Cancelled', Payment::first()->status);
        $this->book($this->ben)->assertCreated();
    }

    public function test_paid_but_never_returned_is_confirmed_by_the_scheduler(): void
    {
        $this->book($this->aina);
        $this->stripe->finish('cs_test_1', 'succeeded', self::FPX);
        $this->travel(5)->minutes();

        $this->artisan('schedule:test', ['--name' => 'finz:sync-payments'])->assertSuccessful();
        $this->assertSame('Confirmed', Booking::first()->bookingStatus);
        $this->assertSame('Maybank2U', Payment::first()->bank);
    }

    public function test_leaving_stripe_frees_the_court(): void
    {
        $this->book($this->aina);
        $this->as($this->aina)->postJson('/api/payments/cancel', ['sessionId' => 'cs_test_1'])->assertJsonPath('payment.status', 'Cancelled');
        $this->assertSame('expired', $this->stripe->sessions['cs_test_1']['status']);
        $this->book($this->ben)->assertCreated();
    }

    public function test_a_late_payment_never_double_books_a_court(): void
    {
        $this->book($this->aina);
        $this->travel(40)->minutes();
        PaymentService::releaseExpiredHolds();
        $this->book($this->ben)->assertCreated();

        $this->stripe->finish('cs_test_1', 'succeeded', self::FPX);
        app(PaymentService::class)->syncFromStripe(\Stripe\Checkout\Session::constructFrom($this->stripe->sessions['cs_test_1']));

        $this->assertSame('RefundDue', Payment::find(1)->status);
        $this->assertSame('Cancelled', Booking::find(1)->bookingStatus);
        $this->assertSame(0, $this->aina->fresh()->rewardPoints);
        $this->confirm($this->aina, 'cs_test_1')->assertJsonPath('payment.status', 'RefundDue');
        Mail::assertNothingSent();
    }

    public function test_a_late_payment_still_counts_when_the_court_is_free(): void
    {
        $this->book($this->aina);
        $this->travel(40)->minutes();
        PaymentService::releaseExpiredHolds();

        $this->stripe->finish('cs_test_1', 'succeeded', self::FPX);
        app(PaymentService::class)->syncFromStripe(\Stripe\Checkout\Session::constructFrom($this->stripe->sessions['cs_test_1']));
        $this->assertSame('Confirmed', Booking::first()->bookingStatus);
    }
}
