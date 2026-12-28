<?php

namespace App\Services;

use App\Models\User;

/**
 * Which social matches fit a member: one of their favourite sports, at their own level for that sport
 * (both set in their profile). Those matches are marked in the match lobby.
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
}
