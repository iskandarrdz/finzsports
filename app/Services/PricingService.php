<?php

namespace App\Services;

use App\Models\PricingRule;
use Carbon\Carbon;

class PricingService
{
    /** Public holidays use the 'PH' rate group. */
    private const PUBLIC_HOLIDAYS = ['2026-07-07', '2026-08-31', '2026-09-16', '2026-12-25'];

    /**
     * Map an operating date to the dayGroup label used in pricing_rules for this facility type.
     * Hours after midnight (00:00-02:00) belong to the previous day's session, so they use that day's group.
     */
    public function dayGroup(string $facilityType, string $date): string
    {
        if (in_array($date, self::PUBLIC_HOLIDAYS, true)) {
            return 'PH';
        }

        $day = Carbon::parse($date)->dayOfWeekIso; // 1 = Mon ... 7 = Sun

        if ($day === 7) {
            return 'Sun';
        }
        if ($day >= 5) {
            return 'Fri-Sat';
        }

        // Badminton and Pickleball_Standard group Mon-Thu together;
        // Futsal and Pickleball_Rubber price Monday separately.
        if (in_array($facilityType, ['Badminton', 'Pickleball_Standard'], true)) {
            return 'Mon-Thu';
        }

        return $day === 1 ? 'Mon' : 'Tue-Thu';
    }

    /**
     * Hourly rate for a facility type at an operating date + start hour (8..25, where 24 = 00:00 next day).
     *
     * pricing_rules only covers part of the 08:00-02:00 opening hours, so hours outside every band
     * use the nearest band of the same day: before the first band -> first band's rate,
     * after the last band (e.g. late night 21:00-02:00) -> last band's rate.
     * Returns null only when the facility type/day has no rules at all.
     */
    public function hourlyRate(string $facilityType, string $date, int $hour): ?float
    {
        $rules = PricingRule::where('facilityType', $facilityType)
            ->where('dayGroup', $this->dayGroup($facilityType, $date))
            ->orderBy('startTime')
            ->get(['startTime', 'endTime', 'hourlyRate']);

        if ($rules->isEmpty()) {
            return null;
        }

        $time = sprintf('%02d:00:00', $hour); // "25:00:00" sorts after every rule, as intended

        $match = $rules->first(fn ($r) => $r->startTime <= $time && $time < $r->endTime)
            ?? ($time < $rules->first()->startTime ? $rules->first() : $rules->last());

        return (float) $match->hourlyRate;
    }
}
