<?php

namespace App\Services;

use App\Jobs\SendPaymentReceipt;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Collection;
use App\Support\Mongo;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Stripe\Checkout\Session;
use Stripe\Exception\ApiErrorException;
use Stripe\Exception\InvalidRequestException;
use Stripe\StripeClient;

/**
 * Stripe Checkout payment gateway.
 *
 * Flow: reserve courts (Pending) -> createCheckout() -> member pays on Stripe's page ->
 * back on /user/payment/success the app calls confirm(), which asks Stripe directly whether the
 * session is paid (never trusting the browser) -> markPaid(). Cancelled or abandoned checkouts
 * are released so the courts become free again.
 */
class PaymentService
{
    /** FPX bank codes as Stripe reports them, and the names members know. */
    private const FPX_BANKS = [
        'affin_bank' => 'Affin Bank', 'agrobank' => 'Agrobank', 'alliance_bank' => 'Alliance Bank', 'ambank' => 'AmBank',
        'bank_islam' => 'Bank Islam', 'bank_muamalat' => 'Bank Muamalat', 'bank_of_china' => 'Bank of China', 'bank_rakyat' => 'Bank Rakyat',
        'bsn' => 'BSN', 'cimb' => 'CIMB Clicks', 'deutsche_bank' => 'Deutsche Bank', 'hong_leong_bank' => 'Hong Leong Bank',
        'hsbc' => 'HSBC Bank', 'kfh' => 'KFH', 'maybank2e' => 'Maybank2E', 'maybank2u' => 'Maybank2U', 'ocbc' => 'OCBC Bank',
        'pb_enterprise' => 'PB Enterprise', 'public_bank' => 'Public Bank', 'rhb' => 'RHB Bank', 'standard_chartered' => 'Standard Chartered', 'uob' => 'UOB Bank',
    ];

    /** Extra minutes a court stays held after Stripe's page closes, so a bank transfer made at the last second is still seen. */
    private const HOLD_GRACE = 5;

    protected StripeClient $stripe;

    public function __construct()
    {
        $secret = config('services.stripe.secret');
        if (! $secret) {
            throw new \RuntimeException('Stripe is not configured: set STRIPE_SECRET in .env');
        }
        $this->stripe = new StripeClient($secret);
    }

    /**
     * Creates a Stripe Checkout session for reserved bookings and records the payment.
     *
     * @param  Collection<int, Booking>  $bookings  reserved (Pending) bookings sharing one transactionID
     * @param  ?string  $method  'card' or 'fpx'; null lets the member pick on Stripe's page (assistant)
     */
    public function createCheckout(User $user, string $purpose, Collection $bookings, string $txnID, float $total, ?int $matchID = null, ?string $method = null): Payment
    {
        $bookings->each(fn (Booking $b) => $b->loadMissing('facility'));
        $currency = config('services.stripe.currency', 'myr');
        $expiresAt = now()->addMinutes(max(30, config('services.stripe.hold_minutes', 30)) + 1);

        $lineItems = $bookings->map(fn (Booking $b) => [
            'quantity' => 1,
            'price_data' => [
                'currency' => $currency,
                'unit_amount' => (int) round($b->totalAmount * 100),
                'product_data' => [
                    'name' => ($purpose === 'Match' ? 'Match court: ' : '').$b->facility->facilityName,
                    'description' => self::slotLabel($b),
                ],
            ],
        ])->values()->all();

        $base = rtrim(config('app.url'), '/');

        $session = $this->stripe->checkout->sessions->create(($method ? ['allowed_payment_method_types' => [$method]] : []) + [
            'mode' => 'payment',
            'line_items' => $lineItems,
            'client_reference_id' => $txnID,
            'metadata' => array_filter([
                'transactionID' => $txnID,
                'purpose' => $purpose,
                'userID' => (string) $user->userID,
                'matchID' => $matchID ? (string) $matchID : null,
            ]),
            'payment_intent_data' => [
                'description' => "FINZ Sports {$purpose} {$txnID}",
                'metadata' => ['transactionID' => $txnID],
            ],
            'expires_at' => $expiresAt->timestamp,
            'success_url' => $base.'/user/payment/success?session_id={CHECKOUT_SESSION_ID}',
            'cancel_url' => $base.'/user/payment/cancelled?session_id={CHECKOUT_SESSION_ID}',
        ]);

        // Stripe quietly drops methods that aren't turned on in the Dashboard
        if ($method && ! in_array($method, $session->payment_method_types ?? [], true)) {
            $this->stripe->checkout->sessions->expire($session->id);
            throw InvalidRequestException::factory("Payment method {$method} is not enabled in Stripe.");
        }

        return Payment::create([
            'userID' => $user->userID,
            'transactionID' => $txnID,
            'purpose' => $purpose,
            'amount' => round($total, 2),
            'currency' => $currency,
            'paymentMethod' => $method,
            'stripeSessionId' => $session->id,
            'status' => 'Pending',
            'expiresAt' => $expiresAt->copy()->addMinutes(self::HOLD_GRACE),
        ])->setAttribute('checkoutUrl', $session->url);
    }

    /**
     * Called when the member returns from Stripe. Verifies the session with Stripe itself.
     * Returns the payment (Paid, Pending if still processing, or Expired/Cancelled).
     */
    public function confirm(User $user, string $sessionId): ?Payment
    {
        $payment = Payment::where('stripeSessionId', $sessionId)->where('userID', $user->userID)->first();
        if (! $payment) {
            return null;
        }

        if ($payment->status === 'Pending') {
            $this->syncFromStripe($this->stripe->checkout->sessions->retrieve($sessionId));
        }

        return $payment->fresh();
    }

    /** Member pressed "back" on Stripe: close the checkout and free the courts. */
    public function cancel(User $user, string $sessionId): ?Payment
    {
        $payment = Payment::where('stripeSessionId', $sessionId)->where('userID', $user->userID)->first();
        if (! $payment || $payment->status !== 'Pending') {
            return $payment;
        }

        $session = $this->stripe->checkout->sessions->retrieve($sessionId);
        if ($session->status === 'open') {
            try {
                $session = $this->stripe->checkout->sessions->expire($sessionId);
            } catch (\Throwable $e) {
                Log::warning('Stripe session expire failed', ['session' => $sessionId, 'error' => $e->getMessage()]);
                $session = $this->stripe->checkout->sessions->retrieve($sessionId); // probably paid a moment ago
            }
        }

        if ($session->status === 'complete') {
            $this->syncFromStripe($session); // paid after all (e.g. in another tab), or the bank is still processing it
        } else {
            self::release($payment, 'Cancelled');
        }

        return $payment->fresh();
    }

    /** Applies a Stripe Checkout Session's state (from confirm() or a webhook) to our records. */
    public function syncFromStripe(Session $session): void
    {
        $payment = Payment::where('stripeSessionId', $session->id)->first();
        if (! $payment) {
            return;
        }

        $intentID = is_string($session->payment_intent) ? $session->payment_intent : $session->payment_intent?->id;

        if ($session->payment_status === 'paid') {
            $this->recordMethod($payment, $intentID); // before markPaid, so the receipt email has it
            self::markPaid($payment, $intentID);
        } elseif ($session->status === 'expired') {
            self::release($payment, 'Expired');
        } elseif ($session->status === 'complete' && $intentID && $payment->status === 'Pending') {
            // Finished on Stripe but the bank hasn't settled it (some corporate FPX accounts need a second approval)
            match ($this->stripe->paymentIntents->retrieve($intentID)->status) {
                'processing' => $payment->update(['expiresAt' => now()->addHour()]), // keep holding; checked again by syncPending()
                'requires_payment_method', 'canceled' => self::release($payment, 'Cancelled'), // the bank refused it
                default => null,
            };
        }
    }

    /**
     * Asks Stripe about every checkout still waiting after a few minutes. Catches members who paid but
     * never came back to the site, even when the webhook isn't set up. Runs from the scheduler.
     */
    public function syncPending(): int
    {
        $payments = Payment::where('status', 'Pending')
            ->where('gateway', 'Stripe')
            ->where('dateAdded', '<', now()->subMinutes(3))
            ->get();

        foreach ($payments as $payment) {
            try {
                $this->syncFromStripe($this->stripe->checkout->sessions->retrieve($payment->stripeSessionId));
            } catch (\Throwable $e) {
                Log::warning('Stripe sync failed', ['payment' => $payment->transactionID, 'error' => $e->getMessage()]);
            }
        }

        return $payments->count();
    }

    /** Saves how it was paid and, for FPX, the bank and bank transaction ID that must be shown to the payer. */
    private function recordMethod(Payment $payment, ?string $intentID): void
    {
        if (! $intentID || $payment->paymentMethod === 'card' || $payment->bankReference) {
            return;
        }

        try {
            $details = $this->stripe->paymentIntents->retrieve($intentID, ['expand' => ['latest_charge']])->latest_charge?->payment_method_details;
            if ($details) {
                $bank = $details->fpx->bank ?? null;
                $payment->update([
                    'paymentMethod' => $details->type,
                    'bank' => $bank ? (self::FPX_BANKS[$bank] ?? Str::headline($bank)) : null,
                    'bankReference' => $details->fpx->transaction_id ?? null,
                ]);
            }
        } catch (\Throwable $e) {
            Log::warning('Stripe payment method lookup failed', ['payment' => $payment->transactionID, 'error' => $e->getMessage()]); // never blocks the booking
        }
    }

    /** What to tell the member when Stripe refuses to start a checkout. */
    public static function startFailedMessage(?string $method, ApiErrorException $e): string
    {
        Log::error('Stripe checkout failed', ['method' => $method, 'error' => $e->getMessage()]);

        // e.g. FPX isn't turned on in the Stripe Dashboard
        return $method === 'fpx' && $e instanceof InvalidRequestException
            ? __('Online banking (FPX) is unavailable right now. Please pay by card.')
            : __('The payment gateway is unavailable right now. Please try again.');
    }

    /** Payment succeeded: confirm the bookings, award reward points (1 per RM paid). Safe to call twice. */
    public static function markPaid(Payment $payment, ?string $paymentIntentId = null): void
    {
        $justPaid = Mongo::transaction(function () use ($payment, $paymentIntentId) {
            Payment::lockForWrite($payment->paymentID);
            $payment = Payment::whereKey($payment->paymentID)->first();
            if (in_array($payment->status, ['Paid', 'RefundDue'], true)) {
                return false; // webhook, return page and scheduler can all report the same payment
            }

            // Paid after the hold was released, and someone else has the court now: never double-book it
            if ($payment->status !== 'Pending' && self::courtsRetaken($payment)) {
                $payment->update(['status' => 'RefundDue', 'paidAt' => now(), 'stripePaymentIntentId' => $paymentIntentId]);
                Booking::where('transactionID', $payment->transactionID)
                    ->update(['cancelReason' => 'Payment arrived after the court was released. Refund RM '.number_format($payment->amount, 2).' due.']);
                Log::critical('Late payment: refund the member in Stripe', ['payment' => $payment->transactionID]);

                return false;
            }

            $payment->update(['status' => 'Paid', 'paidAt' => now(), 'stripePaymentIntentId' => $paymentIntentId]);

            Booking::where('transactionID', $payment->transactionID)
                ->update(['paymentStatus' => 'Paid', 'bookingStatus' => 'Confirmed']);

            GameMatch::whereIn('bookingID', Booking::where('transactionID', $payment->transactionID)->pluck('bookingID')->all())
                ->where('matchStatus', 'Cancelled')
                ->update(['matchStatus' => 'Open']);

            if ($payment->userID !== null) { // walk-in guests have no account to collect points
                User::where('userID', $payment->userID)->getQuery()->increment('rewardPoints', (int) floor($payment->amount));
            }

            return true;
        });

        if ($justPaid) {
            $paymentID = $payment->paymentID;
            Mongo::afterCommit(fn () => rescue(fn () => SendPaymentReceipt::dispatch($paymentID))); 
        }
    }

    private static function courtsRetaken(Payment $payment): bool
    {
        return $payment->bookings()->get()->contains(function (Booking $b) {
            Facility::lockForWrite($b->facilityID); // same lock as BookingService::reserve

            return Booking::where('facilityID', $b->facilityID)->where('bookingDate', $b->bookingDate)
                ->where('bookingStatus', '!=', 'Cancelled')->where('transactionID', '!=', $b->transactionID)
                ->where('startTime', '<', $b->endTime)->where('endTime', '>', $b->startTime)->exists();
        });
    }

    /** Payment did not happen: cancel its bookings (freeing the courts) and any match on them. */
    public static function release(Payment $payment, string $status): void
    {
        Mongo::transaction(function () use ($payment, $status) {
            Payment::lockForWrite($payment->paymentID);
            $payment = Payment::whereKey($payment->paymentID)->first();
            if ($payment->status !== 'Pending') {
                return;
            }

            $payment->update(['status' => $status]);

            $bookingIDs = Booking::where('transactionID', $payment->transactionID)->pluck('bookingID')->all();
            Booking::whereIn('bookingID', $bookingIDs)->update(['bookingStatus' => 'Cancelled']);
            GameMatch::whereIn('bookingID', $bookingIDs)->update(['matchStatus' => 'Cancelled']);
        });
    }

    /** Frees courts held by checkouts that were abandoned past their hold time. Cheap; called before availability checks. */
    public static function releaseExpiredHolds(): void
    {
        Payment::where('status', 'Pending')
            ->where('expiresAt', '<', now())
            ->get()
            ->each(fn (Payment $p) => self::release($p, 'Expired'));
    }

    /** API shape of a payment + its bookings for the success / cancelled pages. */
    public static function present(Payment $payment): array
    {
        $bookings = $payment->bookings()->with('facility')->get();
        $first = $bookings->first();
        $match = $first ? GameMatch::whereIn('bookingID', $bookings->pluck('bookingID')->all())->first() : null;

        return [
            'status' => $payment->status,
            'purpose' => $payment->purpose,
            'method' => $payment->methodLabel(),
            'bank' => $payment->bank,
            'bankReference' => $payment->bankReference,
            'amount' => number_format($payment->amount, 2, '.', ''),
            'currency' => strtoupper($payment->currency),
            'txnID' => $payment->transactionID,
            'paidAt' => $payment->paidAt?->translatedFormat('M d, Y H:i'),
            'pointsEarned' => $payment->status === 'Paid' ? (int) floor($payment->amount) : 0,
            'bookingIDs' => $bookings->map(fn ($b) => 'BKG-'.$b->bookingID)->values(),
            'courts' => $bookings->map(fn ($b) => $b->facility?->facilityName)->values(),
            'date' => $first ? \Carbon\Carbon::parse($first->bookingDate)->translatedFormat('M d, Y') : null,
            'time' => $first ? self::timeRange($first) : null,
            'matchID' => $match?->matchID,
        ];
    }

    private static function timeRange(Booking $b): string
    {
        return BookingService::displayTime($b->startTime).' - '.BookingService::displayTime($b->endTime);
    }

    private static function slotLabel(Booking $b): string
    {
        return \Carbon\Carbon::parse($b->bookingDate)->translatedFormat('D, M d Y').', '.self::timeRange($b);
    }
}
