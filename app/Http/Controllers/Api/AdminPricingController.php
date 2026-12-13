<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PricingRule;
use App\Services\BookingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Staff portal: hourly rates (pricing_rules).
 *
 * A rule is a time band for one court type and day group, e.g. Badminton, Fri-Sat, 18:00-24:00, RM 22/h.
 * Hours are stored as "HH:00:00"; values past 24 mean after midnight (25:00 = 01:00 next day).
 * Changes only affect new bookings: existing bookings keep the amount they were sold at.
 */
class AdminPricingController extends Controller
{
    /** Day groups PricingService::dayGroup() produces for each court type. */
    public static function dayGroups(string $type): array
    {
        return in_array($type, ['Badminton', 'Pickleball_Standard'], true)
            ? ['Mon-Thu', 'Fri-Sat', 'Sun', 'PH']
            : ['Mon', 'Tue-Thu', 'Fri-Sat', 'Sun', 'PH'];
    }

    /** GET /api/admin/pricing */
    public function index(): JsonResponse
    {
        $rules = PricingRule::orderBy('startTime')->get()->groupBy('facilityType');

        $types = collect(AdminFacilityController::types())->map(fn (string $type) => [
            'type' => $type,
            'label' => str_replace('_', ' ', $type),
            'sport' => BookingService::sportOf($type),
            'groups' => collect(self::dayGroups($type))->map(fn (string $group) => [
                'group' => $group,
                'rules' => ($rules->get($type) ?? collect())->where('dayGroup', $group)->sortBy('startTime')->values()
                    ->map(fn (PricingRule $r) => [
                        'id' => $r->ruleID,
                        'start' => self::hourOf($r->startTime),
                        'end' => self::hourOf($r->endTime, true),
                        'rate' => (float) $r->hourlyRate,
                    ]),
            ]),
        ]);

        return response()->json(['success' => true, 'types' => $types]);
    }

    /** POST /api/admin/pricing  {facilityType, dayGroup, start, end, rate} */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'facilityType' => ['required', Rule::in(AdminFacilityController::types())],
            'dayGroup' => ['required', 'string'],
            ...$this->bandRules(),
        ]);
        if (! in_array($data['dayGroup'], self::dayGroups($data['facilityType']), true)) {
            return response()->json(['success' => false, 'message' => __('That day group does not apply to this court type.')], 422);
        }
        if ($error = $this->bandError($data['facilityType'], $data['dayGroup'], $data['start'], $data['end'])) {
            return $error;
        }

        PricingRule::create([
            'facilityType' => $data['facilityType'],
            'dayGroup' => $data['dayGroup'],
            'startTime' => self::timeOf($data['start']),
            'endTime' => self::timeOf($data['end']),
            'hourlyRate' => round((float) $data['rate'], 2),
        ]);

        return response()->json(['success' => true, 'message' => 'Rate added. New bookings use it straight away.'], 201);
    }

    /** PUT /api/admin/pricing/{id}  {start, end, rate} */
    public function update(Request $request, int $id): JsonResponse
    {
        $rule = PricingRule::findOrFail($id);
        $data = $request->validate($this->bandRules());
        if ($error = $this->bandError($rule->facilityType, $rule->dayGroup, $data['start'], $data['end'], $id)) {
            return $error;
        }

        $rule->update([
            'startTime' => self::timeOf($data['start']),
            'endTime' => self::timeOf($data['end']),
            'hourlyRate' => round((float) $data['rate'], 2),
        ]);

        return response()->json(['success' => true, 'message' => 'Rate updated. Existing bookings keep the price they were paid at.']);
    }

    /** DELETE /api/admin/pricing/{id} */
    public function destroy(int $id): JsonResponse
    {
        $rule = PricingRule::findOrFail($id);
        if (PricingRule::where('facilityType', $rule->facilityType)->where('dayGroup', $rule->dayGroup)->count() <= 1) {
            return response()->json(['success' => false, 'message' => __('This is the only rate for :group. Without it those days could not be booked, so edit it instead.', ['group' => $rule->dayGroup])], 422);
        }

        $rule->delete();

        return response()->json(['success' => true, 'message' => __('Rate removed.')]);
    }

    private function bandRules(): array
    {
        return [
            'start' => ['required', 'integer', 'min:'.BookingService::OPEN_HOUR, 'max:'.(BookingService::CLOSE_HOUR - 1)],
            'end' => ['required', 'integer', 'gt:start', 'max:'.BookingService::CLOSE_HOUR],
            'rate' => ['required', 'numeric', 'min:0', 'max:9999'],
        ];
    }

    private function bandError(string $type, string $group, int $start, int $end, ?int $exceptID = null): ?JsonResponse
    {
        $overlap = PricingRule::where('facilityType', $type)->where('dayGroup', $group)
            ->where('ruleID', '!=', $exceptID ?? -1)->get()
            ->first(fn (PricingRule $r) => self::hourOf($r->startTime) < $end && $start < self::hourOf($r->endTime, true));

        return $overlap
            ? response()->json(['success' => false, 'message' => __('That time overlaps the :group band (:from - :to).', ['group' => $group, 'from' => self::label(self::hourOf($overlap->startTime)), 'to' => self::label(self::hourOf($overlap->endTime, true))])], 422)
            : null;
    }

    /** "18:00:00" -> 18. An end of "23:59:59" (older rules) counts as 24. */
    private static function hourOf(string $time, bool $isEnd = false): int
    {
        [$h, $m] = array_map('intval', explode(':', $time) + [0, 0]);

        return $isEnd && $m > 0 ? $h + 1 : $h;
    }

    private static function timeOf(int $hour): string
    {
        return sprintf('%02d:00:00', $hour);
    }

    private static function label(int $hour): string
    {
        return sprintf('%02d:00', $hour % 24).($hour >= 24 ? ' (+1)' : '');
    }
}
