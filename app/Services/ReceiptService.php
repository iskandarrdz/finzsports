<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Support\Collection;

/**
 * Official PDF receipts. Shared by the download endpoint (ReceiptController)
 * and the receipt email (SendPaymentReceipt), so both always show the same document.
 */
class ReceiptService
{
    /** Only payments that actually went through get a receipt. */
    public const RECEIPT_STATUSES = ['Paid', 'Refunded'];

    /** The member's court bookings that were paid (incl. later refunded). */
    public static function paidBookings(User $user)
    {
        return Booking::with(['facility', 'match'])
            ->where('userID', $user->userID)
            ->whereIn('paymentStatus', self::RECEIPT_STATUSES);
    }

    /** Receipt data for one transaction, or null when nothing in it was paid. */
    public static function forTransaction(User $user, string $txnID): ?array
    {
        $bookings = self::paidBookings($user)->where('transactionID', $txnID)->get();

        return $bookings->isEmpty() ? null : self::receipt($txnID, $bookings);
    }

    /**
     * Any paid transaction with the person it is for (member or walk-in guest). For staff and the
     * receipt email only: it does not check who is asking.
     *
     * @return array{0: User, 1: array}|null
     */
    public static function withContact(string $txnID): ?array
    {
        $bookings = Booking::with(['facility', 'match', 'user'])->where('transactionID', $txnID)
            ->whereIn('paymentStatus', self::RECEIPT_STATUSES)->get();
        $contact = $bookings->first()?->contact();

        return $contact ? [$contact, self::receipt($txnID, $bookings)] : null;
    }

    /** Renders one receipt as a PDF (dompdf instance). */
    public static function pdf(User $user, array $receipt)
    {
        return Pdf::loadView('receipts.receipt', [
            'user' => $user,
            'r' => $receipt,
            'logo' => self::logo(),
            'issuedAt' => now(),
        ])->setPaper('a4');
    }

    public static function filename(array $receipt): string
    {
        return 'FINZ-Receipt-'.$receipt['txnID'].'.pdf';
    }

    /** Receipt data for one transaction (one or more courts paid together). */
    public static function receipt(string $txnID, Collection $bookings): array
    {
        $payment = Payment::where('transactionID', $txnID)->where('status', 'Paid')->first();
        $match = $bookings->first(fn (Booking $b) => $b->match !== null)?->match;
        $first = $bookings->first();

        $items = $bookings->sortBy(fn (Booking $b) => [$b->bookingDate, $b->startTime, $b->facility?->facilityName])
            ->values()
            ->map(function (Booking $b) {
                $hours = max(1, (int) round(BookingService::startsAt($b)->diffInMinutes(BookingService::endsAt($b)) / 60));
                $amount = round((float) $b->totalAmount, 2);

                return [
                    'ref' => 'BKG-'.str_pad($b->bookingID, 4, '0', STR_PAD_LEFT),
                    'court' => $b->facility?->facilityName ?? 'Court',
                    'location' => $b->facility?->location,
                    'sport' => BookingService::sportOf($b->facility?->facilityType ?? ''),
                    'date' => str_starts_with((string) $b->bookingDate, '0000') ? __('Date not set') : Carbon::parse($b->bookingDate)->translatedFormat('D, d M Y'),
                    'time' => BookingService::displayTime($b->startTime).' – '.BookingService::displayTime($b->endTime),
                    'hours' => $hours,
                    'rate' => round($amount / $hours, 2),
                    'amount' => $amount,
                ];
            })->all();

        $total = round(collect($items)->sum('amount'), 2);
        $refunded = $bookings->every(fn (Booking $b) => $b->paymentStatus === 'Refunded');

        return [
            'number' => 'RCP-'.preg_replace('/^(TXN|BKG)-/', '', $txnID),
            'txnID' => $txnID,
            'type' => $match ? __('Social Match (Host)') : __('Court Booking'),
            'matchTitle' => $match ? ($match->matchTitle ?: __(':sport Session', ['sport' => BookingService::sportOf($first->facility?->facilityType ?? '')])) : null,
            'paidAt' => $payment?->paidAt ?? Carbon::parse($first->dateUpdated),
            'method' => ! $payment ? __('Counter payment') : $payment->methodLabel().($payment->bank ? ', '.$payment->bank : ''),
            'reference' => match ($payment?->gateway) {
                'DuitNow' => $payment->providerTxnRef,
                'Counter' => $payment->providerTxnRef ?: $payment->transactionID,
                default => $payment?->bankReference ?: $payment?->stripePaymentIntentId,
            },
            'currency' => $payment?->currency ?? 'MYR',
            'items' => $items,
            'total' => $total,
            'points' => $refunded || $first->isGuest() ? 0 : (int) floor($total),
            'guest' => $first->isGuest(),
            'refunded' => $refunded,
        ];
    }

    /** Logo as a data URI so dompdf never needs file or network access. */
    public static function logo(): ?string
    {
        // JPEG on white: dompdf can embed it without the PHP GD extension
        $path = public_path('images/finz-logo-receipt.jpg');

        return is_file($path) ? 'data:image/jpeg;base64,'.base64_encode(file_get_contents($path)) : null;
    }
}
