<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Services\BookingService;
use App\Services\DuitNow\DuitNowService;
use App\Services\PaymentService;
use App\Support\Mongo;
use Illuminate\Support\Facades\Log;
use Stripe\Exception\ApiErrorException;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BookingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $bookings = $request->user()->bookings()
            ->with(['facility', 'match'])
            ->orderByDesc('bookingDate')
            ->orderByDesc('startTime')
            ->get()
            ->map(function (Booking $b) {
                $sport = BookingService::sportOf($b->facility?->facilityType ?? '');
                $start = BookingService::startsAt($b);
                $end = BookingService::endsAt($b);

                // One status the member understands
                $status = match (true) {
                    $b->bookingStatus === 'Cancelled' => $b->paymentStatus === 'Refunded' ? 'Refunded' : 'Cancelled',
                    $b->paymentStatus !== 'Paid' => 'Pending',
                    $end->lessThanOrEqualTo(now()) => 'Completed',
                    $start->lessThanOrEqualTo(now()) => 'In Progress',
                    default => 'Confirmed',
                };

                return [
                    'id' => 'BKG-'.str_pad($b->bookingID, 4, '0', STR_PAD_LEFT),
                    'facility' => $b->facility?->facilityName,
                    'sport' => $sport,
                    'date' => Carbon::parse($b->bookingDate)->translatedFormat('D, M d, Y'),
                    'dateISO' => (string) $b->bookingDate,
                    // 24-hour, e.g. "23:00 - 02:00 (+1)"
                    'time' => BookingService::displayTime($b->startTime).' – '.BookingService::displayTime($b->endTime),
                    'amount' => round((float) $b->totalAmount, 2),
                    'status' => $status,
                    'type' => $b->match ? 'Match' : 'Court',
                    'matchID' => $b->match?->matchID,
                    'matchTitle' => $b->match ? ($b->match->matchTitle ?: __(':sport Session', ['sport' => $sport])) : null,
                    'matchStatus' => $b->match?->matchStatus,
                    'txnID' => $b->transactionID,
                    'startsAt' => $start->toIso8601String(),
                    'upcoming' => $end->greaterThan(now()),
                    'cancelReason' => $b->bookingStatus === 'Cancelled' ? $b->cancelReason : null, // set when staff cancel it
                ];
            });

        return response()->json(['success' => true, 'bookings' => $bookings]);
    }

    /**
     * GET /api/availability?sport=Badminton&date=2026-11-24&startHour=20&duration=2
     * Every court of the sport with status (Available/Booked/Maintenance) and price for that slot.
     */
    public function availability(Request $request, BookingService $service): JsonResponse
    {
        $data = $request->validate($this->slotRules() + [
            'sport' => ['required', Rule::in(array_keys(BookingService::SPORTS))],
        ]);

        if ($error = $service->slotError($data['date'], $data['startHour'], $data['duration'])) {
            return response()->json(['success' => false, 'message' => $error], 422);
        }

        return response()->json([
            'success' => true,
            'facilities' => $service->availability($data['sport'], $data['date'], $data['startHour'], $data['duration']),
        ]);
    }

    /**
     * POST /api/bookings  { facilityIDs: [2, 3], date, startHour, duration }
     * Reserves the courts (held while paying) and starts a Stripe Checkout.
     * Responds with checkoutUrl; the booking is confirmed only after Stripe confirms payment.
     */
    public function store(Request $request, BookingService $service): JsonResponse
    {
        $data = $request->validate($this->slotRules() + [
            'facilityIDs' => 'required|array|min:1|max:20',
            'facilityIDs.*' => 'integer|distinct',
            'paymentMethod' => 'nullable|in:card,duitnow', // card = Stripe (default), duitnow = DuitNow QR
        ]);
        $user = $request->user();
        $method = $data['paymentMethod'] ?? 'card';

        if ($method === 'duitnow') {
            return $this->storeWithDuitNow($user, $data, $service);
        }

        try {
            $result = Mongo::transaction(function () use ($service, $user, $data) {
                $reserved = $service->reserve($user->userID, $data['facilityIDs'], $data['date'], $data['startHour'], $data['duration']);
                if (is_string($reserved)) {
                    return $reserved;
                }

                // If Stripe fails, the exception rolls the reservation back
                return app(PaymentService::class)->createCheckout($user, 'Booking', $reserved['bookings'], $reserved['txnID'], $reserved['total']);
            });
        } catch (ApiErrorException $e) {
            Log::error('Stripe checkout failed', ['error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => __('The payment gateway is unavailable right now. Please try again.')], 502);
        }

        if (is_string($result)) {
            return response()->json(['success' => false, 'message' => $result], 422);
        }

        return response()->json([
            'success' => true,
            'checkoutUrl' => $result->checkoutUrl,
            'txnID' => $result->transactionID,
            'total' => $result->amount,
        ], 201);
    }

    /** Same reservation, paid by DuitNow QR instead of Stripe. Responds with the QR instead of a checkoutUrl. */
    private function storeWithDuitNow($user, array $data, BookingService $service): JsonResponse
    {
        try {
            $result = Mongo::transaction(function () use ($service, $user, $data) {
                $reserved = $service->reserve($user->userID, $data['facilityIDs'], $data['date'], $data['startHour'], $data['duration']);
                if (is_string($reserved)) {
                    return $reserved;
                }

                // If the QR provider fails, the exception rolls the reservation back
                return app(DuitNowService::class)->createQr($user, 'Booking', $reserved['bookings'], $reserved['txnID'], $reserved['total']);
            });
        } catch (\Throwable $e) {
            Log::error('DuitNow QR creation failed', ['error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => __('DuitNow QR is unavailable right now. Please try again or pay by card.')], 502);
        }

        if (is_string($result)) {
            return response()->json(['success' => false, 'message' => $result], 422);
        }

        return response()->json(['success' => true, 'gateway' => 'DuitNow', 'payment' => DuitNowService::present($result)], 201);
    }

    /** Shared validation for a date + start hour + duration slot (hours 8..25, 24 = 00:00 next day). */
    public static function slotRules(): array
    {
        return [
            'date' => 'required|date_format:Y-m-d|after_or_equal:'.BookingService::earliestDate(),
            'startHour' => 'required|integer|min:'.BookingService::OPEN_HOUR.'|max:'.(BookingService::CLOSE_HOUR - 1),
            'duration' => 'required|integer|min:1|max:'.BookingService::MAX_DURATION,
        ];
    }
}
