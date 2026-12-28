<?php

namespace App\Jobs;

use App\Mail\BookingReceiptMail;
use App\Models\Payment;
use App\Services\ReceiptService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use MongoDB\BSON\UTCDateTime;

/**
 * Emails the official PDF receipt once a payment is verified as Paid.
 *
 * Dispatched only by PaymentService::markPaid() on the Pending -> Paid transition, after the
 * transaction commits. Safe to run more than once: the payment is claimed atomically through
 * `receiptEmailedAt`, so a member never gets the same receipt twice.
 */
class SendPaymentReceipt implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public array $backoff = [60, 300];

    public function __construct(public int $paymentID) {}

    public function handle(): void
    {
        $payment = Payment::find($this->paymentID);
        if (! $payment || $payment->status !== 'Paid') {
            return; // never for pending, failed, expired or cancelled payments
        }

        if (! self::claim($payment)) {
            return; // already emailed (or being emailed by another worker)
        }

        try {
            [$user, $receipt] = ReceiptService::withContact($payment->transactionID) ?? [null, null];
            if ($receipt && ! $user->userEmail) {
                return; // walk-in guest who left no email: staff print the receipt instead
            }
            if (! $receipt) {
                Log::warning('Receipt email skipped: no paid bookings for payment', ['payment' => $payment->transactionID]);

                return;
            }

            Mail::to($user->userEmail, $user->userFullName)->locale($user->preferredLocale())->send(new BookingReceiptMail($user, $payment, $receipt));
        } catch (\Throwable $e) {
            self::unclaim($payment); // let the retry send it
            throw $e;
        }
    }

    /** Marks the payment's receipt as emailed; false if that already happened. */
    private static function claim(Payment $payment): bool
    {
        return Payment::query()->getQuery()
            ->where('paymentID', $payment->paymentID)
            ->where('status', 'Paid')
            ->whereNull('receiptEmailedAt')
            ->update(['receiptEmailedAt' => new UTCDateTime(now())]) > 0;
    }

    private static function unclaim(Payment $payment): void
    {
        Payment::query()->getQuery()->where('paymentID', $payment->paymentID)->update(['receiptEmailedAt' => null]);
    }
}
