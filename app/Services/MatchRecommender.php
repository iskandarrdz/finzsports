<?php

namespace App\Services;

use App\Models\GameMatch;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Which social matches fit a member: one of their favourite sports, at their own level for that sport
 * (both set in their profile). Marks cards in the match lobby and decides who gets new-match alerts.
 */
class MatchRecommender
{
    public const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

    /** One of the member's sports, at their level for that sport or open to all levels. */
    public static function fits(User $user, string $sport, string $level): bool
    {
        $levels = $user->sportLevels;

        return isset($levels[$sport]) && in_array($level, [$levels[$sport], 'All Levels'], true);
    }

    /** Turned on "Email me about new matches". */
    public static function wantsAlerts(User $user): bool
    {
        return $user->emailNewMatches === true;
    }

    /**
     * Matches a member can be told about: still open to join, not theirs, and both the sport and
     * the level fit.
     *
     * @param  Collection<int, GameMatch>  $matches  with booking.facility and participants loaded
     * @return Collection<int, GameMatch>
     */
    public static function alertable(User $user, Collection $matches): Collection
    {
        return $matches->filter(fn (GameMatch $m) => $m->isJoinable()
            && $m->hostUserID !== $user->userID
            && ! $m->participants->contains('userID', $user->userID)
            && self::fits($user, BookingService::sportOf($m->booking->facility?->facilityType ?? ''), $m->skillLevel))->values();
    }
}
