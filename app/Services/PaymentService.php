<?php

namespace App\Services;

use App\Jobs\SendPaymentReceipt;
use App\Models\Booking;
use App\Models\GameMatch;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Collection;
use App\Support\Mongo;
use Illuminate\Support\Facades\Log;
use Stripe\Checkout\Session;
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
    private StripeClient $stripe;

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
     */
    public function createCheckout(User $user, string $purpose, Collection $bookings, string $txnID, float $total, ?int $matchID = null): Payment
    {
        $bookings->each(fn (Booking $b) => $b->loadMissing('facility'));
        $currency = config('services.stripe.currency', 'myr');
        $expiresAt = now()->addMinutes(max(30, config('services.stripe.hold_minutes', 30)) + 1); // Stripe needs >= 30 min

        $lineItems = $bookings->map(fn (Booking $b) => [
            'quantity' => 1,
            'price_data' => [
                'currency' => $currency,
                'unit_amount' => (int) round($b->totalAmount * 100), // sen
                'product_data' => [
                    'name' => ($purpose === 'Match' ? 'Match court: ' : '').$b->facility->facilityName,
                    'description' => self::slotLabel($b),
                ],
            ],
        ])->values()->all();

        $base = rtrim(config('app.url'), '/');

        $session = $this->stripe->checkout->sessions->create([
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

        return Payment::create([
            'userID' => $user->userID,
            'transactionID' => $txnID,
            'purpose' => $purpose,
            'amount' => round($total, 2),
            'currency' => $currency,
            'stripeSessionId' => $session->id,
            'status' => 'Pending',
            'expiresAt' => $expiresAt,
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
        if ($session->payment_status === 'paid') {
            // Paid after all (e.g. paid in another tab) -> keep it
            $this->syncFromStripe($session);

            return $payment->fresh();
        }

        if ($session->status === 'open') {
            try {
                $this->stripe->checkout->sessions->expire($sessionId);
            } catch (\Throwable $e) {
                Log::warning('Stripe session expire failed', ['session' => $sessionId, 'error' => $e->getMessage()]);
            }
        }

        self::release($payment, 'Cancelled');

        return $payment->fresh();
    }

    /** Applies a Stripe Checkout Session's state (from confirm() or a webhook) to our records. */
    public function syncFromStripe(Session $session): void
    {
        $payment = Payment::where('stripeSessionId', $session->id)->first();
        if (! $payment) {
            return;
        }

        if ($session->payment_status === 'paid') {
            self::markPaid($payment, is_string($session->payment_intent) ? $session->payment_intent : $session->payment_intent?->id);
        } elseif ($session->status === 'expired') {
            self::release($payment, 'Expired');
        }
    }

    /**
     * Payment succeeded: confirm the bookings, award reward points (1 per RM paid). Idempotent.
     */
    public static function markPaid(Payment $payment, ?string $paymentIntentId = null): void
    {
        $justPaid = Mongo::transaction(function () use ($payment, $paymentIntentId) {
            Payment::lockForWrite($payment->paymentID); // webhook + return page can arrive together
            $payment = Payment::whereKey($payment->paymentID)->first();
            if ($payment->status === 'Paid') {
                return false; // already processed (e.g. webhook + return page both arrived)
            }

            $payment->update(['status' => 'Paid', 'paidAt' => now(), 'stripePaymentIntentId' => $paymentIntentId]);

            Booking::where('transactionID', $payment->transactionID)
                ->update(['paymentStatus' => 'Paid', 'bookingStatus' => 'Confirmed']);

            // A match that was cancelled because its hold lapsed comes back once it is actually paid
            GameMatch::whereIn('bookingID', Booking::where('transactionID', $payment->transactionID)->pluck('bookingID')->all())
                ->where('matchStatus', 'Cancelled')
                ->update(['matchStatus' => 'Open']);

            User::where('userID', $payment->userID)->getQuery()->increment('rewardPoints', (int) floor($payment->amount));

            return true;
        });

        // Only the one call that moved it Pending -> Paid emails the receipt, and only after the
        // payment is committed (markPaid may run inside DuitNow's webhook transaction).
        if ($justPaid) {
            $paymentID = $payment->paymentID;
            Mongo::afterCommit(fn () => rescue(fn () => SendPaymentReceipt::dispatch($paymentID))); // email trouble never breaks a payment
        }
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
