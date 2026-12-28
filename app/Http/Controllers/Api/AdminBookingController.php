<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\Payment;
use App\Models\User;
use App\Services\BookingService;
use App\Services\PaymentService;
use App\Support\Mongo;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Staff portal: day schedule, walk-in bookings at the counter, cancel / refund and check-in. */
class AdminBookingController extends Controller
{
    public const COUNTER_METHODS = ['Cash', 'Card terminal', 'DuitNow QR (counter)'];

    /** GET /api/admin/schedule?date=Y-m-d : every court and its bookings for one operating day */
    public function schedule(Request $request): JsonResponse
    {
        PaymentService::releaseExpiredHolds();
        $date = $request->validate(['date' => ['nullable', 'date_format:Y-m-d']])['date'] ?? BookingService::earliestDate();

        $bookings = Booking::with(['user', 'match.courts', 'facility'])->where('bookingDate', $date)
            ->where('bookingStatus', '!=', 'Cancelled')->orderBy('startTime')->get();

        $courts = Facility::orderBy('facilityType')->orderBy('facilityID')->get()->map(fn (Facility $f) => [
            'id' => $f->facilityID,
            'name' => $f->facilityName,
            'type' => $f->facilityType,
            'sport' => BookingService::sportOf($f->facilityType),
            'status' => $f->status === 'Maintenance' ? 'Maintenance' : 'Available',
        ]);

        $paid = $bookings->where('paymentStatus', 'Paid');
        $hoursOpen = BookingService::CLOSE_HOUR - BookingService::OPEN_HOUR;
        $hoursBooked = $bookings->sum(fn (Booking $b) => self::hour($b->endTime) - self::hour($b->startTime));

        return response()->json([
            'success' => true,
            'date' => $date,
            'label' => Carbon::parse($date)->translatedFormat('l, j F Y'),
            'today' => BookingService::earliestDate(),
            'open' => BookingService::OPEN_HOUR,
            'close' => BookingService::CLOSE_HOUR,
            'courts' => $courts,
            'bookings' => $bookings->map(fn (Booking $b) => AdminController::presentBooking($b) + [
                'facilityID' => (int) $b->facilityID,
                'start' => self::hour($b->startTime),
                'end' => self::hour($b->endTime),
            ])->values(),
            'summary' => [
                'bookings' => $bookings->count(),
                'revenue' => round((float) $paid->sum('totalAmount'), 2),
                'checkedIn' => $bookings->whereNotNull('checkedInAt')->count(),
                'pending' => $bookings->where('paymentStatus', 'Pending')->count(),
                'occupancy' => $courts->count() ? (int) round($hoursBooked / ($courts->count() * $hoursOpen) * 100) : 0,
            ],
        ]);
    }

    /**
     * POST /api/admin/bookings : walk-in booking made at the counter for a member (userID) or a
     * guest without an account (guest: {name, phone?, email?}), paid on the spot. It goes through the same rules as an online booking (opening hours,
     * clashes, maintenance, pricing), then is marked Paid, so points (members only),
     * receipt email and reminders all work as usual.
     */
    public function store(Request $request, BookingService $service): JsonResponse
    {
        $data = $request->validate([
            'userID' => ['nullable', 'required_without:guest', 'integer'],
            'guest' => ['nullable', 'array'],
            'guest.name' => ['required_without:userID', 'nullable', 'string', 'min:2', 'max:100'],
            'guest.phone' => ['nullable', 'string', 'max:20'],
            'guest.email' => ['nullable', 'email', 'max:100'],
            'facilityIDs' => ['required', 'array', 'min:1', 'max:6'],
            'facilityIDs.*' => ['integer', 'distinct'],
            'date' => ['required', 'date_format:Y-m-d'],
            'startHour' => ['required', 'integer', 'min:'.BookingService::OPEN_HOUR, 'max:'.(BookingService::CLOSE_HOUR - 1)],
            'duration' => ['required', 'integer', 'min:1', 'max:'.BookingService::MAX_DURATION],
            'method' => ['required', Rule::in(self::COUNTER_METHODS)],
            'reference' => ['nullable', 'string', 'max:60'],
        ]);

        $member = isset($data['userID']) ? User::find($data['userID']) : null;
        if (isset($data['userID']) && ! $member) {
            return response()->json(['success' => false, 'message' => __('That member no longer exists.')], 422);
        }
        $staff = $request->user();
        $guest = $member ? [] : [
            'guestName' => $data['guest']['name'],
            'guestPhone' => $data['guest']['phone'] ?? null,
            'guestEmail' => $data['guest']['email'] ?? null,
        ];

        $result = Mongo::transaction(function () use ($service, $data, $member, $guest, $staff) {
            $reserved = $service->reserve($member?->userID, $data['facilityIDs'], $data['date'], $data['startHour'], $data['duration'], $guest);
            if (is_string($reserved)) {
                return $reserved;
            }

            Booking::where('transactionID', $reserved['txnID'])->update(['bookedBy' => $staff->userID, 'source' => 'Counter']);

            $payment = Payment::create([
                'userID' => $member?->userID,
                'transactionID' => $reserved['txnID'],
                'purpose' => 'Booking',
                'gateway' => 'Counter',
                'providerRef' => $data['method'],
                'providerTxnRef' => $data['reference'] ?? null,
                'amount' => $reserved['total'],
                'currency' => 'myr',
                'status' => 'Pending',
                'expiresAt' => now()->addMinutes(5),
            ]);
            PaymentService::markPaid($payment); // confirms the courts, awards points, queues the receipt

            return $reserved;
        });

        if (is_string($result)) {
            return response()->json(['success' => false, 'message' => $result], 422);
        }

        $email = $guest['guestEmail'] ?? null;
        $receipt = match (true) {
            $member !== null => __('Receipt sent to the member.'),
            $email !== null => __('Receipt sent to :email.', ['email' => $email]),
            default => __('Open the booking to print the receipt.'),
        };

        return response()->json([
            'success' => true,
            'txnID' => $result['txnID'],
            'message' => trans_choice('Booked :n court for :name (:txn), paid RM :total by :method.|Booked :n courts for :name (:txn), paid RM :total by :method.',
                $result['bookings']->count(), ['n' => $result['bookings']->count(), 'name' => $member?->userFullName ?? $guest['guestName'], 'txn' => $result['txnID'], 'total' => number_format($result['total'], 2), 'method' => __($data['method'])]).' '.$receipt,
        ], 201);
    }

    /** POST /api/admin/bookings/{id}/cancel  {reason, refund: bool} */
    public function cancel(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:200'],
            'refund' => ['boolean'],
        ]);
        $refund = (bool) ($data['refund'] ?? false);
        $staffID = $request->user()->userID;

        $error = Mongo::transaction(function () use ($id, $data, $refund, $staffID) {
            Booking::lockForWrite($id);
            $b = Booking::whereKey($id)->first();
            if (! $b) {
                return __('Booking not found.');
            }
            if ($b->bookingStatus === 'Cancelled') {
                return __('This booking is already cancelled.');
            }
            if ($b->bookingStatus !== 'Confirmed') {
                return __('This booking is still awaiting payment. Unpaid holds are released automatically when the checkout expires.');
            }
            if (BookingService::endsAt($b)->lessThanOrEqualTo(now())) {
                return __('This session has already ended, so it can no longer be cancelled.');
            }

            $wasPaid = $b->paymentStatus === 'Paid';
            $b->forceFill([
                'bookingStatus' => 'Cancelled',
                'paymentStatus' => $wasPaid && $refund ? 'Refunded' : $b->paymentStatus,
                'cancelReason' => trim($data['reason']),
                'cancelledAt' => now(),
                'cancelledBy' => $staffID,
            ])->save();

            // A match goes on while it still has a court; it is cancelled with its last one
            if ($b->matchID !== null) {
                GameMatch::lockForWrite($b->matchID);
                $match = GameMatch::whereKey($b->matchID)->first();
                $left = Booking::where('matchID', $b->matchID)->where('bookingStatus', 'Confirmed')->orderBy('bookingID')->first();
                if ($match && ! $left) {
                    $match->update(['matchStatus' => 'Cancelled']);
                } elseif ($match && $match->bookingID === $b->bookingID) {
                    $match->update(['bookingID' => $left->bookingID]); // this was its main court
                }
            }

            // A refund takes back the reward points this booking earned (never below zero)
            if ($wasPaid && $refund && $b->userID !== null && ($member = User::whereKey($b->userID)->first())) {
                $member->forceFill(['rewardPoints' => max(0, (int) $member->rewardPoints - (int) floor($b->totalAmount))])->save();
            }

            return null;
        });

        if ($error) {
            return response()->json(['success' => false, 'message' => $error], 422);
        }

        return response()->json(['success' => true, 'message' => match (true) {
            ! $refund => __('Booking cancelled. The court is free again.'),
            (bool) Booking::find($id)?->isGuest() => __('Booking cancelled and marked as refunded. The court is free again.'),
            default => __('Booking cancelled and marked as refunded. The court is free again and the reward points were taken back.'),
        }]);
    }

    /** POST /api/admin/bookings/{id}/check-in : member arrived at the counter */
    public function checkIn(Request $request, int $id): JsonResponse
    {
        $b = Booking::findOrFail($id);

        $error = match (true) {
            $b->bookingStatus !== 'Confirmed' || $b->paymentStatus !== 'Paid' => __('Only confirmed, paid bookings can be checked in.'),
            $b->checkedInAt !== null => __('Already checked in at :time.', ['time' => $b->checkedInAt->format('H:i')]),
            now()->lessThan(BookingService::startsAt($b)->subHour()) => __('Check-in opens 1 hour before the session (:time).', ['time' => BookingService::startsAt($b)->subHour()->translatedFormat('M d, H:i')]),
            now()->greaterThan(BookingService::endsAt($b)) => __('This session has already ended.'),
            default => null,
        };
        if ($error) {
            return response()->json(['success' => false, 'message' => $error], 422);
        }

        $b->forceFill(['checkedInAt' => now(), 'checkedInBy' => $request->user()->userID])->save();

        return response()->json(['success' => true, 'message' => __(':name checked in for :court.', ['name' => $b->contact()?->userFullName ?? __('Member'), 'court' => $b->facility?->facilityName ?? __('the court')])]);
    }

    /** "18:00:00" -> 18 (a "23:59:59" end counts as 24) */
    private static function hour(?string $time): int
    {
        [$h, $m] = array_map('intval', explode(':', (string) $time) + [0, 0]);

        return $m > 0 ? $h + 1 : $h;
    }
}
