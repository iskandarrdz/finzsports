<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Facility;
use App\Services\BookingService;
use App\Services\PricingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Staff portal: courts (add, edit, maintenance, delete/archive, restore).
 *
 * A court with booking history is archived (soft-deleted) rather than erased, so old bookings,
 * receipts and revenue reports keep its name. A court is never removed while it still has
 * upcoming bookings: staff must cancel them first (or close it for maintenance instead).
 */
class AdminFacilityController extends Controller
{
    public function __construct(private PricingService $pricing) {}

    /** Facility types the booking page understands (each has its own pricing rules). */
    public static function types(): array
    {
        return array_merge(...array_values(BookingService::SPORTS));
    }

    /** GET /api/admin/facilities */
    public function index(): JsonResponse
    {
        $today = BookingService::earliestDate();
        $upcoming = Booking::where('bookingStatus', '!=', 'Cancelled')->where('bookingDate', '>=', $today)
            ->get(['facilityID', 'bookingDate'])->groupBy('facilityID');
        $revenue = Booking::where('paymentStatus', 'Paid')->where('bookingStatus', '!=', 'Cancelled')
            ->get(['facilityID', 'totalAmount'])->groupBy('facilityID')->map(fn ($rows) => $rows->sum('totalAmount'));
        $history = Booking::get(['facilityID'])->countBy('facilityID');

        $present = fn (Facility $f) => [
            'id' => $f->facilityID,
            'ref' => 'FAC-'.str_pad($f->facilityID, 3, '0', STR_PAD_LEFT),
            'name' => $f->facilityName,
            'type' => $f->facilityType,
            'sport' => BookingService::sportOf($f->facilityType),
            'location' => $f->location,
            'capacity' => (int) $f->capacity,
            'description' => $f->description,
            'status' => $f->status === 'Maintenance' ? 'Maintenance' : 'Available',
            'peakRate' => $this->pricing->hourlyRate($f->facilityType, now()->toDateString(), 20),
            'offPeakRate' => $this->pricing->hourlyRate($f->facilityType, now()->toDateString(), 10),
            'bookingsToday' => $upcoming->get($f->facilityID)?->where('bookingDate', $today)->count() ?? 0,
            'upcomingBookings' => $upcoming->get($f->facilityID)?->count() ?? 0,
            'totalBookings' => (int) ($history[$f->facilityID] ?? 0),
            'revenue' => round((float) ($revenue[$f->facilityID] ?? 0), 2),
            'archivedAt' => $f->deletedAt?->translatedFormat('M d, Y'),
        ];

        return response()->json([
            'success' => true,
            'types' => collect(self::types())->map(fn ($t) => ['type' => $t, 'sport' => BookingService::sportOf($t), 'label' => str_replace('_', ' ', $t)]),
            'facilities' => Facility::orderBy('facilityType')->orderBy('facilityID')->get()->map($present)->values(),
            'archived' => Facility::onlyTrashed()->orderByDesc('deletedAt')->get()->map($present)->values(),
        ]);
    }

    /** POST /api/admin/facilities */
    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        if ($clash = $this->nameTaken($data['facilityName'])) {
            return $clash;
        }

        $facility = Facility::create($data + ['status' => 'Available']);

        return response()->json(['success' => true, 'id' => $facility->facilityID, 'message' => "{$facility->facilityName} was added and is open for booking."], 201);
    }

    /** PUT /api/admin/facilities/{id} */
    public function update(Request $request, int $id): JsonResponse
    {
        $facility = Facility::findOrFail($id);
        $data = $this->validated($request);
        if ($clash = $this->nameTaken($data['facilityName'], $id)) {
            return $clash;
        }

        // Upcoming bookings were priced and sold for the current court type
        if ($data['facilityType'] !== $facility->facilityType && ($n = $this->upcomingCount($id)) > 0) {
            return response()->json([
                'success' => false,
                'message' => trans_choice('This court has :n upcoming booking. Its type can only be changed once it is finished or cancelled.|This court has :n upcoming bookings. Its type can only be changed once they are finished or cancelled.', $n, ['n' => $n]),
            ], 422);
        }

        $facility->update($data);

        return response()->json(['success' => true, 'message' => __(':name was updated.', ['name' => $facility->facilityName])]);
    }

    /** PUT /api/admin/facilities/{id}/status  {status: Available|Maintenance} */
    public function status(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', Rule::in(['Available', 'Maintenance'])]]);
        $facility = Facility::findOrFail($id);
        $facility->update(['status' => $data['status']]);

        return response()->json([
            'success' => true,
            'message' => $data['status'] === 'Maintenance'
                ? __(':name is closed for maintenance. Members can no longer book it (existing bookings are kept).', ['name' => $facility->facilityName])
                : __(':name is open for booking again.', ['name' => $facility->facilityName]),
        ]);
    }

    /** DELETE /api/admin/facilities/{id} */
    public function destroy(int $id): JsonResponse
    {
        $facility = Facility::findOrFail($id);

        if (($n = $this->upcomingCount($id)) > 0) {
            return response()->json([
                'success' => false,
                'message' => trans_choice(':name still has :n upcoming booking. Cancel it first, or close the court for maintenance instead.|:name still has :n upcoming bookings. Cancel them first, or close the court for maintenance instead.', $n, ['name' => $facility->facilityName, 'n' => $n]),
            ], 422);
        }

        if (Booking::where('facilityID', $id)->exists()) {
            $facility->delete(); // archive: booking history keeps pointing at it

            return response()->json(['success' => true, 'archived' => true, 'message' => __(':name was removed. Its past bookings are kept in the history, and you can restore it from Archived courts.', ['name' => $facility->facilityName])]);
        }

        $facility->forceDelete();

        return response()->json(['success' => true, 'archived' => false, 'message' => __(':name was deleted.', ['name' => $facility->facilityName])]);
    }

    /** POST /api/admin/facilities/{id}/restore */
    public function restore(int $id): JsonResponse
    {
        $facility = Facility::onlyTrashed()->findOrFail($id);
        if ($clash = $this->nameTaken($facility->facilityName)) {
            return $clash;
        }

        $facility->restore();
        $facility->update(['status' => 'Maintenance']); // staff reopen it once it's ready

        return response()->json(['success' => true, 'message' => __(':name was restored in Maintenance mode. Reopen it when it is ready for booking.', ['name' => $facility->facilityName])]);
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'facilityName' => ['required', 'string', 'min:3', 'max:80'],
            'facilityType' => ['required', Rule::in(self::types())],
            'location' => ['required', 'string', 'max:80'],
            'capacity' => ['required', 'integer', 'min:1', 'max:50'],
            'description' => ['nullable', 'string', 'max:300'],
        ], [
            'facilityType.in' => __('Choose a court type from the list.'),
        ]);

        $data['facilityName'] = preg_replace('/\s+/', ' ', trim($data['facilityName']));
        $data['location'] = trim($data['location']);
        $data['description'] = isset($data['description']) ? (trim($data['description']) ?: null) : null;

        return $data;
    }

    private function nameTaken(string $name, ?int $exceptID = null): ?JsonResponse
    {
        $taken = Facility::where('facilityID', '!=', $exceptID ?? -1)->pluck('facilityName')
            ->contains(fn ($n) => mb_strtolower($n) === mb_strtolower($name));

        return $taken
            ? response()->json(['success' => false, 'message' => __('A court named ":name" already exists.', ['name' => $name]), 'errors' => ['facilityName' => [__('This name is already used by another court.')]]], 422)
            : null;
    }

    /** Bookings that still hold this court: confirmed or awaiting payment, today or later. */
    private function upcomingCount(int $id): int
    {
        return Booking::where('facilityID', $id)
            ->where('bookingStatus', '!=', 'Cancelled')
            ->where('bookingDate', '>=', BookingService::earliestDate())
            ->get(['bookingDate', 'startTime', 'endTime'])
            ->filter(fn (Booking $b) => BookingService::endsAt($b)->greaterThan(now()))
            ->count();
    }
}
