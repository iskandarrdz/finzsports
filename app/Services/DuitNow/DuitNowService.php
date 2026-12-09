<?php

namespace App\Services\DuitNow;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\User;
use App\Services\PaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use App\Support\Mongo;
use Illuminate\Support\Facades\Log;

/**
 * DuitNow QR payments. Runs next to Stripe and never calls it.
 *
 * Flow: reserve courts (Pending) -> createQr() -> member scans and pays in their bank / e-wallet app
 * -> the provider calls our webhook (server to server, verified) -> handleWebhook() checks reference,
 * amount and currency, then reuses PaymentService::markPaid() exactly like Stripe does.
 * Unpaid QRs expire and PaymentService::release() frees the courts.
 */
class DuitNowService
{
    public const GATEWAY = 'DuitNow';

    private DuitNowGateway $gateway;

    public function __construct()
    {
        $this->gateway = self::resolveGateway();
    }

    public static function resolveGateway(): DuitNowGateway
    {
        $driver = config('services.duitnow.driver', 'simulation');

        if ($driver === 'simulation') {
            if (app()->isProduction()) {
                throw new \RuntimeException('DuitNow simulation mode is disabled in production. Configure a real DuitNow provider.');
            }
            $secret = config('services.duitnow.simulation_secret') ?: hash_hmac('sha256', 'duitnow-simulation', (string) config('app.key'));

            return new SimulationGateway($secret);
        }

        // Real providers are added here once their official API documentation and credentials are supplied.
        throw new \RuntimeException("DuitNow provider \"{$driver}\" is not implemented yet. Supply the provider's API documentation and credentials.");
    }

    public function gateway(): DuitNowGateway
    {
        return $this->gateway;
    }

    /**
     * Creates a dynamic QR for reserved bookings and records the payment.
     *
     * @param  Collection<int, Booking>  $bookings  reserved (Pending) bookings sharing one transactionID
     */
    public function createQr(User $user, string $purpose, Collection $bookings, string $txnID, float $total): Payment
    {
        $payment = Payment::create([
            'userID' => $user->userID,
            'transactionID' => $txnID,
            'purpose' => $purpose,
            'gateway' => self::GATEWAY,
            'amount' => round($total, 2),
            'currency' => 'myr',
            'status' => 'Pending',
            'expiresAt' => now()->addMinutes(max(5, config('services.duitnow.hold_minutes', 15))),
            'isSimulated' => $this->gateway->isSimulation(),
        ]);

        $qr = $this->gateway->createQr($payment); // throws -> caller's transaction rolls the reservation back
        $payment->update(['providerRef' => $qr['providerRef'], 'qrPayload' => $qr['qrPayload']]);

        return $payment;
    }

    /** The member's DuitNow payment by transaction ID (or null). Frees it first if its QR expired. */
    public function find(User $user, string $txnID): ?Payment
    {
        $payment = Payment::where('gateway', self::GATEWAY)->where('transactionID', $txnID)->where('userID', $user->userID)->first();
        if (! $payment) {
            return null;
        }

        if ($payment->status === 'Pending') {
            // Optional provider-side check (real drivers only), in case a webhook was missed
            if ($result = $this->gateway->queryStatus($payment)) {
                $this->apply($result);
            }
            if ($payment->fresh()->status === 'Pending' && $payment->expiresAt->isPast()) {
                PaymentService::release($payment, 'Expired');
            }
        }

        return $payment->fresh();
    }

    public function cancel(User $user, string $txnID): ?Payment
    {
        $payment = $this->find($user, $txnID);
        if ($payment && $payment->status === 'Pending') {
            PaymentService::release($payment, 'Cancelled');
        }

        return $payment?->fresh();
    }

    /**
     * Server-to-server callback from the provider.
     * Returns [httpStatus, message]. Always 2xx for authentic callbacks we've handled (incl. duplicates),
     * so the provider stops retrying.
     */
    public function handleWebhook(Request $request): array
    {
        $event = $this->gateway->verifyWebhook($request);
        if (! $event) {
            Log::warning('DuitNow webhook rejected: invalid signature or payload', ['ip' => $request->ip()]);

            return [400, 'Invalid signature.'];
        }

        return $this->apply($event);
    }

    /** Simulation only: sends a signed "paid" callback through the real webhook handler. */
    public function simulatePayment(User $user, string $txnID): array
    {
        if (! $this->gateway instanceof SimulationGateway) {
            return [403, 'Simulated payments are only available in simulation mode.'];
        }
        $payment = $this->find($user, $txnID);
        if (! $payment) {
            return [404, 'Payment not found.'];
        }
        if ($payment->status !== 'Pending') {
            return [409, "This payment is already {$payment->status}."];
        }

        [$body, $signature] = $this->gateway->simulatedCallback($payment);
        $callback = Request::create('/api/duitnow/webhook', 'POST', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_'.strtoupper(str_replace('-', '_', SimulationGateway::SIGNATURE_HEADER)) => $signature,
        ], $body);

        return $this->handleWebhook($callback);
    }

    /** Applies a verified, normalised provider event. Validates everything before marking paid. */
    private function apply(array $event): array
    {
        if (! in_array($event['event'], ['payment.succeeded'], true)) {
            return [200, 'Ignored event.'];
        }

        return Mongo::transaction(function () use ($event) {
            $payment = Payment::where('gateway', self::GATEWAY)
                ->where('transactionID', $event['reference'])
                ->first();

            if (! $payment) {
                Log::warning('DuitNow webhook: unknown reference', $event);

                return [404, 'Unknown reference.'];
            }

            // Duplicate deliveries of the same webhook can't both pass the checks below
            Payment::lockForWrite($payment->paymentID);
            $payment->refresh();

            // Duplicate delivery of the same provider transaction, or already paid: nothing to do
            if ($payment->status === 'Paid') {
                return [200, 'Already processed.'];
            }
            if (Payment::where('providerTxnRef', $event['providerTxnRef'])->whereKeyNot($payment->paymentID)->exists()) {
                Log::warning('DuitNow webhook: provider transaction already used for another payment', $event);

                return [409, 'Transaction reference already used.'];
            }

            // Must match exactly what we asked for
            $expectedSen = (int) round($payment->amount * 100);
            $paidSen = (int) round(((float) $event['amount']) * 100);
            if ($paidSen !== $expectedSen || ($event['currency'] !== '' && $event['currency'] !== strtoupper($payment->currency))) {
                Log::error('DuitNow webhook: amount/currency mismatch', ['payment' => $payment->transactionID, 'expected' => $expectedSen, 'event' => $event]);

                return [422, 'Amount or currency does not match.'];
            }
            if ($event['providerRef'] && $payment->providerRef && $event['providerRef'] !== $payment->providerRef) {
                Log::error('DuitNow webhook: QR reference mismatch', ['payment' => $payment->transactionID, 'event' => $event]);

                return [422, 'QR reference does not match.'];
            }

            if ($payment->status !== 'Pending') {
                // Money arrived after the hold was released (courts may be taken): needs a manual refund/review
                $payment->update(['providerTxnRef' => $event['providerTxnRef']]);
                Log::critical('DuitNow payment received for a released booking: manual review/refund needed', ['payment' => $payment->transactionID, 'status' => $payment->status, 'event' => $event]);

                return [200, 'Recorded for manual review.'];
            }

            $payment->update(['providerTxnRef' => $event['providerTxnRef']]);
            PaymentService::markPaid($payment); // same confirmation + reward points as Stripe (idempotent)

            return [200, 'Payment confirmed.'];
        });
    }

    /** API shape for the QR checkout page. */
    public static function present(Payment $payment): array
    {
        return PaymentService::present($payment) + [
            'gateway' => self::GATEWAY,
            'simulated' => (bool) $payment->isSimulated,
            'qrPayload' => $payment->status === 'Pending' ? $payment->qrPayload : null,
            'providerRef' => $payment->providerRef,
            'expiresAt' => $payment->expiresAt?->toIso8601String(),
        ];
    }
}
