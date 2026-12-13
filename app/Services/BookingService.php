<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Facility;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use App\Support\Mongo;

/**
 * Booking rules shared by bookings and matches.
 *
 * Opening hours are 08:00 - 02:00. A booking belongs to the operating date it starts on, and hours
 * after midnight are stored past 24 (e.g. 01:00 next day = "25:00:00"; stored as zero-padded strings, so they still sort correctly).
 * This keeps a whole session on one bookingDate so overlap checks stay simple.
 */
class BookingService
{
    public const OPEN_HOUR = 8;    // 08:00
    public const CLOSE_HOUR = 26;  // 02:00 next day
    public const MAX_DURATION = 6;

    /** Sports shown on the booking page and the facility types they include. */
    public const SPORTS = [
        'Badminton' => ['Badminton'],
        'Futsal' => ['Futsal'],
        'Pickleball' => ['Pickleball_Rubber', 'Pickleball_Standard'],
    ];

    public function __construct(private PricingService $pricing) {}

    /** Sport name for a facility type, e.g. "Pickleball_Rubber" -> "Pickleball". */
    public static function sportOf(string $facilityType): string
    {
        foreach (self::SPORTS as $sport => $types) {
            if (in_array($facilityType, $types, true)) {
                return $sport;
            }
        }

        return $facilityType;
    }

    /** Real start/end moments of a booking (hours past 24 roll into the next day). */
    public static function startsAt(Booking $b): Carbon
    {
        return Carbon::parse($b->bookingDate)->addSeconds(self::seconds($b->startTime));
    }

    public static function endsAt(Booking $b): Carbon
    {
        return Carbon::parse($b->bookingDate)->addSeconds(self::seconds($b->endTime));
    }

    private static function seconds(string $time): int
    {
        [$h, $m, $s] = array_map('intval', explode(':', $time) + [0, 0, 0]);

        return $h * 3600 + $m * 60 + $s;
    }

    /** Earliest operating date still bookable: until 02:00, yesterday's session is still open. */
    public static function earliestDate(): string
    {
        return now()->subHours(self::CLOSE_HOUR - 24)->toDateString();
    }

    public static function timeString(int $hour): string
    {
        return sprintf('%02d:00:00', $hour);
    }

    /** "25:00:00" -> "01:00 (+1)", "21:00:00" -> "21:00". */
    public static function displayTime(?string $time): string
    {
        if (! $time) {
            return '';
        }
        [$h, $m] = array_map('intval', explode(':', $time));

        return sprintf('%02d:%02d', $h % 24, $m).($h >= 24 ? ' (+1)' : '');
    }

    /** Returns an error message, or null when the slot is valid. */
    public function slotError(string $date, int $startHour, int $duration): ?string
    {
        if ($startHour < self::OPEN_HOUR || $startHour >= self::CLOSE_HOUR) {
            return __('Courts are open from 08:00 to 02:00.');
        }
        if ($duration < 1 || $duration > self::MAX_DURATION) {
            return __('Duration must be between 1 and :max hours.', ['max' => self::MAX_DURATION]);
        }
        if ($startHour + $duration > self::CLOSE_HOUR) {
            return __('Bookings must end by 02:00. Please choose a shorter duration or an earlier start.');
        }
        if (Carbon::parse($date)->addHours($startHour)->lessThanOrEqualTo(now())) {
            return __('That start time has already passed. Please choose a later time.');
        }

        return null;
    }

    /** IDs of facilities that already have a booking overlapping the slot. */
    public function busyFacilityIds(string $date, int $startHour, int $duration): Collection
    {
        return Booking::where('bookingDate', $date)
            ->where('bookingStatus', '!=', 'Cancelled')
            ->where('startTime', '<', self::timeString($startHour + $duration))
            ->where('endTime', '>', self::timeString($startHour))
            ->pluck('facilityID')->map(fn ($id) => (int) $id)->unique()->values();
    }

    /**
     * Every court of a sport with its availability and price for the slot.
     * Price = hourly rate at the start hour x duration.
     */
    public function availability(string $sport, string $date, int $startHour, int $duration): Collection
    {
        PaymentService::releaseExpiredHolds(); // abandoned checkouts stop blocking courts

        $busy = $this->busyFacilityIds($date, $startHour, $duration);

        return Facility::whereIn('facilityType', self::SPORTS[$sport])
            ->orderBy('facilityID')
            ->get()
            ->map(function (Facility $f) use ($busy, $date, $startHour, $duration) {
                $rate = $this->pricing->hourlyRate($f->facilityType, $date, $startHour);
                $status = match (true) {
                    $f->status === 'Maintenance' => 'Maintenance',
                    $busy->contains($f->facilityID) => 'Booked',
                    $rate === null => 'Closed',
                    default => 'Available',
                };

                return [
                    'facilityID' => $f->facilityID,
                    'facilityName' => $f->facilityName,
                    'facilityType' => $f->facilityType,
                    'location' => $f->location,
                    'status' => $status,
                    'rate' => $rate,
                    'subtotal' => $rate === null ? null : round($rate * $duration, 2),
                ];
            });
    }

    /**
     * Reserves one or more courts for the same slot under one transaction ID, awaiting payment.
     * Bookings are created as Pending, which holds the courts (busy check counts them) until
     * PaymentService confirms the Stripe payment or releases the hold.
     * All-or-nothing: if any court is unavailable, nothing is reserved.
     *
     * @param  int[]  $facilityIDs
     * @return array{bookings: Collection<int, Booking>, total: float, txnID: string}|string
     */
    public function reserve(int $userID, array $facilityIDs, string $date, int $startHour, int $duration): array|string
    {
        PaymentService::releaseExpiredHolds();

        if ($error = $this->slotError($date, $startHour, $duration)) {
            return $error;
        }

        $facilityIDs = array_map('intval', $facilityIDs);
        $facilities = Facility::whereIn('facilityID', $facilityIDs)->get();
        if ($facilities->count() !== count(array_unique($facilityIDs))) {
            return __('One of the selected courts does not exist.');
        }

        $sports = $facilities->map(fn ($f) => collect(self::SPORTS)->search(fn ($types) => in_array($f->facilityType, $types, true)))->unique();
        if ($sports->count() > 1) {
            return __('All courts in one booking must be for the same sport.');
        }

        if ($down = $facilities->firstWhere('status', 'Maintenance')) {
            return __(':name is under maintenance.', ['name' => $down->facilityName]);
        }

        return Mongo::transaction(function () use ($userID, $facilities, $date, $startHour, $duration) {
            // Two members reserving the same court at once both write the court document, so one
            // transaction conflicts and retries, and then sees the other's booking as busy.
            $facilities->each(fn (Facility $f) => Facility::lockForWrite($f->facilityID));

            $busy = $this->busyFacilityIds($date, $startHour, $duration);
            if ($taken = $facilities->first(fn ($f) => $busy->contains($f->facilityID))) {
                return __(':name is already booked for that time.', ['name' => $taken->facilityName]);
            }

            // Price every court before writing anything, so an error can't leave a partial booking
            $amounts = [];
            foreach ($facilities as $facility) {
                $rate = $this->pricing->hourlyRate($facility->facilityType, $date, $startHour);
                if ($rate === null) {
                    return __('No price is set for :name at that time.', ['name' => $facility->facilityName]);
                }
                $amounts[$facility->facilityID] = round($rate * $duration, 2);
            }

            do {
                $txnID = 'TXN-'.now()->format('ymd').random_int(100000, 999999);
            } while (Booking::where('transactionID', $txnID)->exists());
            $total = array_sum($amounts);
            $bookings = collect();

            foreach ($facilities as $facility) {
                $amount = $amounts[$facility->facilityID];

                $bookings->push(Booking::create([
                    'userID' => $userID,
                    'facilityID' => $facility->facilityID,
                    'bookingDate' => $date,
                    'startTime' => self::timeString($startHour),
                    'endTime' => self::timeString($startHour + $duration),
                    'totalAmount' => $amount,
                    'transactionID' => $txnID,
                    'paymentStatus' => 'Pending',   // becomes Paid/Confirmed once Stripe confirms
                    'bookingStatus' => 'Pending',
                ]));
            }

            // Reward points are awarded only after payment succeeds (PaymentService::markPaid)
            return ['bookings' => $bookings, 'total' => round($total, 2), 'txnID' => $txnID];
        });
    }
}
