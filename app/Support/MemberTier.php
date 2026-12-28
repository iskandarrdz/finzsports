<?php

namespace App\Support;

use App\Models\Booking;
use Illuminate\Support\Collection;

/** Member tier by lifetime points (1 point per RM 1 paid). The only place tiers are defined. */
class MemberTier
{
    private const TIERS = [
        ['name' => 'Rookie', 'min' => 0],
        ['name' => 'Pro', 'min' => 300],
        ['name' => 'Elite', 'min' => 1000],
        ['name' => 'Legend', 'min' => 3000],
    ];

    /** @param  Collection<int, Booking>  $bookings  all of one member's bookings; only paid, uncancelled ones count */
    public static function of(Collection $bookings): array
    {
        $lifetime = (int) floor($bookings
            ->where('paymentStatus', 'Paid')
            ->where('bookingStatus', '!=', 'Cancelled')
            ->sum(fn (Booking $b) => (float) $b->totalAmount));

        $current = self::TIERS[0];
        $next = null;
        foreach (self::TIERS as $i => $t) {
            if ($lifetime >= $t['min']) {
                $current = $t;
                $next = self::TIERS[$i + 1] ?? null;
            }
        }

        return [
            'tier' => $current['name'],
            'lifetimePoints' => $lifetime,
            'nextTier' => $next['name'] ?? null,
            'pointsToNextTier' => $next ? $next['min'] - $lifetime : 0,
            'tierProgress' => $next ? round(($lifetime - $current['min']) / ($next['min'] - $current['min']) * 100) : 100,
        ];
    }
}
