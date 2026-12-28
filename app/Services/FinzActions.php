<?php

namespace App\Services;

use App\Models\Facility;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/**
 * What the AI assistant may do. Reading is free; booking and hosting are two steps:
 * prepare() checks the request and describes it, execute() runs only after the member confirms.
 * Rules, prices, the double-booking lock and payment all come from the same services the pages use.
 */
class FinzActions
{
    private const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'All Levels'];

    public function __construct(private BookingService $bookings, private CheckoutService $checkout) {}

    public function listCourts(): array
    {
        return Facility::orderBy('facilityID')->get()->map(fn (Facility $f) => [
            'facility_id' => $f->facilityID,
            'name' => $f->facilityName,
            'sport' => BookingService::sportOf($f->facilityType),
            'type' => $f->facilityType,
            'location' => $f->location,
            'under_maintenance' => $f->status === 'Maintenance',
        ])->values()->all();
    }

    /** Every court of a sport with availability and price for one slot. */
    public function availability(array $args): array
    {
        $data = Validator::make($args, $this->slotRules() + [
            'sport' => ['required', Rule::in(array_keys(BookingService::SPORTS))],
        ])->validate();

        [$date, $hour, $duration] = [$data['date'], (int) $data['start_hour'], (int) $data['duration']];
        abort_if((bool) ($error = $this->bookings->slotError($date, $hour, $duration)), 422, (string) $error);

        return $this->bookings->availability($data['sport'], $date, $hour, $duration)
            ->map(fn (array $c) => [
                'facility_id' => $c['facilityID'],
                'name' => $c['facilityName'],
                'status' => $c['status'],
                'total_rm' => $c['subtotal'],
            ])->values()->all();
    }

    /**
     * Checks a write request without saving anything.
     *
     * @return array{data: array, total: float, summary: string}
     */
    public function prepare(string $action, array $args): array
    {
        $hosting = $action === 'host_social_match';

        $rules = $this->slotRules() + ($hosting ? [
            'facility_id' => 'required|integer',
            'title' => 'required|string|min:3|max:60',
            'skill_level' => ['nullable', Rule::in(self::LEVELS)],
            'required_players' => 'required|integer|min:2|max:100',
            'description' => 'nullable|string|max:500',
        ] : [
            'facility_ids' => 'required|array|min:1|max:20',
            'facility_ids.*' => 'integer|distinct',
        ]);
        $in = Validator::make($args, $rules)->validate();

        [$date, $hour, $duration] = [$in['date'], (int) $in['start_hour'], (int) $in['duration']];
        abort_if((bool) ($error = $this->bookings->slotError($date, $hour, $duration)), 422, (string) $error);

        $ids = array_map('intval', $hosting ? [$in['facility_id']] : $in['facility_ids']);
        $facilities = Facility::whereIn('facilityID', $ids)->get();
        abort_if($facilities->count() !== count($ids), 422, __('One of the selected courts does not exist.'));

        $sports = $facilities->map(fn (Facility $f) => BookingService::sportOf($f->facilityType))->unique();
        abort_if($sports->count() > 1, 422, __('All courts in one booking must be for the same sport.'));
        $sport = $sports->first();
        abort_unless(isset(BookingService::SPORTS[$sport]), 422, __('One of the selected courts does not exist.'));

        $courts = $this->bookings->availability($sport, $date, $hour, $duration)->whereIn('facilityID', $ids);
        foreach ($courts as $c) {
            abort_if($c['status'] === 'Maintenance', 422, __(':name is under maintenance.', ['name' => $c['facilityName']]));
            abort_if($c['status'] === 'Booked', 422, __(':name is already booked for that time.', ['name' => $c['facilityName']]));
            abort_if($c['status'] !== 'Available', 422, __('No price is set for :name at that time.', ['name' => $c['facilityName']]));
        }
        $total = round($courts->sum('subtotal'), 2);

        $slot = ['date' => $date, 'startHour' => $hour, 'duration' => $duration];
        $words = [
            'courts' => $courts->pluck('facilityName')->implode(', '),
            'date' => Carbon::parse($date)->translatedFormat('l, d M Y'),
            'start' => BookingService::displayTime(BookingService::timeString($hour)),
            'end' => BookingService::displayTime(BookingService::timeString($hour + $duration)),
            'total' => number_format($total, 2),
        ];

        if (! $hosting) {
            return [
                'data' => $slot + ['facilityIDs' => $ids],
                'total' => $total,
                'summary' => __('Book :courts on :date, :start to :end. Total RM :total.', $words),
            ];
        }

        $data = $slot + [
            'facilityID' => $ids[0],
            'title' => trim($in['title']),
            'skillLevel' => $in['skill_level'] ?? 'All Levels',
            'requiredPlayers' => (int) $in['required_players'],
            'description' => $in['description'] ?? null,
        ];

        return [
            'data' => $data,
            'total' => $total,
            'summary' => __('Host ":title" (:level, :players players) at :courts on :date, :start to :end. Court fee RM :total, non-refundable.', $words + [
                'title' => $data['title'],
                'level' => __($data['skillLevel']),
                'players' => $data['requiredPlayers'],
            ]),
        ];
    }

    /**
     * Runs only after the member confirms: reserves through the shared lock and starts Stripe Checkout.
     * Returns the checkout URL; aborts with a message if the slot or price changed in the meantime.
     *
     * @param  array  $data  the data prepare() returned
     */
    public function execute(User $user, string $action, array $data, float $quoted): string
    {
        $slot = ['date' => $data['date'], 'start_hour' => $data['startHour'], 'duration' => $data['duration']];
        $fresh = $this->prepare($action, $action === 'host_social_match'
            ? $slot + [
                'facility_id' => $data['facilityID'],
                'title' => $data['title'],
                'skill_level' => $data['skillLevel'],
                'required_players' => $data['requiredPlayers'],
                'description' => $data['description'],
            ]
            : $slot + ['facility_ids' => $data['facilityIDs']]);

        abort_if(abs($fresh['total'] - $quoted) >= 0.01, 422, __('The price has changed. Please ask again.'));

        $result = $action === 'host_social_match'
            ? $this->checkout->hostMatch($user, $fresh['data'] + ['facilityIDs' => [$fresh['data']['facilityID']]])
            : $this->checkout->bookCourts($user, $fresh['data']);

        abort_if(is_string($result), 422, is_string($result) ? $result : '');

        return is_array($result) ? $result['payment']->checkoutUrl : $result->checkoutUrl;
    }

    private function slotRules(): array
    {
        return [
            'date' => 'required|date_format:Y-m-d|after_or_equal:'.BookingService::earliestDate(),
            'start_hour' => 'required|integer|min:'.BookingService::OPEN_HOUR.'|max:'.(BookingService::CLOSE_HOUR - 1),
            'duration' => 'required|integer|min:1|max:'.BookingService::MAX_DURATION,
        ];
    }
}
