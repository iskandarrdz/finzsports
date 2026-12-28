<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Services\ReceiptService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\Response;

/**
 * PDF receipts for paid court bookings.
 *
 *   GET /api/receipts/{txnID}   one receipt (all courts paid in that transaction)
 *   GET /api/receipts           statement of every paid court booking
 *   GET /api/admin/receipts/{txnID}   staff: the receipt of any member or walk-in guest
 *
 * Add ?download=1 to get it as an attachment; otherwise it opens inline (for printing).
 * The same receipt is emailed after payment (App\Jobs\SendPaymentReceipt).
 */
class ReceiptController extends Controller
{
    public function show(Request $request, string $txnID): Response
    {
        $user = $request->user();
        $receipt = ReceiptService::forTransaction($user, $txnID);

        if (! $receipt) {
            return response()->json(['success' => false, 'message' => __('No paid booking found for this receipt.')], 404);
        }

        return $this->output($request, ReceiptService::pdf($user, $receipt), ReceiptService::filename($receipt));
    }

    /** Staff only (admin middleware). */
    public function staff(Request $request, string $txnID): Response
    {
        [$contact, $receipt] = ReceiptService::withContact($txnID) ?? [null, null];
        if (! $receipt) {
            return response()->json(['success' => false, 'message' => __('No paid booking found for this receipt.')], 404);
        }

        return $this->output($request, ReceiptService::pdf($contact, $receipt), ReceiptService::filename($receipt));
    }

    public function index(Request $request): Response
    {
        $user = $request->user();
        $receipts = ReceiptService::paidBookings($user)
            ->orderByDesc('bookingDate')->orderByDesc('startTime')
            ->get()
            ->groupBy(fn (Booking $b) => $b->transactionID ?: 'BKG-'.$b->bookingID)
            ->map(fn (Collection $group, string $txn) => ReceiptService::receipt($txn, $group))
            ->values();

        if ($receipts->isEmpty()) {
            return response()->json(['success' => false, 'message' => __('You have no paid bookings yet.')], 404);
        }

        $paid = $receipts->where('refunded', false);
        $pdf = Pdf::loadView('receipts.statement', [
            'user' => $user,
            'receipts' => $receipts,
            'logo' => ReceiptService::logo(),
            'issuedAt' => now(),
            'totals' => [
                'count' => $receipts->sum(fn ($r) => count($r['items'])),
                'hours' => $paid->sum(fn ($r) => collect($r['items'])->sum('hours')),
                'paid' => $paid->sum('total'),
                'refunded' => $receipts->where('refunded', true)->sum('total'),
            ],
        ])->setPaper('a4');

        return $this->output($request, $pdf, 'FINZ-Booking-Statement-'.now()->format('Ymd').'.pdf');
    }

    private function output(Request $request, $pdf, string $filename): Response
    {
        return $request->boolean('download') ? $pdf->download($filename) : $pdf->stream($filename);
    }
}
