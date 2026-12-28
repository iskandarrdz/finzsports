<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Collection;

/**
 * "Recommended for you" in the match lobby. Uses only the favourite sports and skill level the
 * member set in their profile, and only if they haven't turned recommendations off.
 */
class MatchRecommender
{
    public const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

    private const LIMIT = 3;

    /** off: turned off. setup: on, but no favourite sport or level chosen yet. on: ready. */
    public static function status(User $user): string
    {
        return match (true) {
            $user->recommendMatches === false => 'off',
            ! $user->favouriteSports && ! $user->skillLevel => 'setup',
            default => 'on',
        };
    }

    /**
     * Best matches first: the member's own level, then matches for all levels. Other sports and
     * other levels are never recommended. Equal matches keep their order (soonest first).
     *
     * @param  Collection<int, array>  $matches  lobby matches as MatchController::present() shapes them
     * @return int[] match IDs
     */
    public static function pick(User $user, Collection $matches): array
    {
        if (self::status($user) !== 'on') {
            return [];
        }
        $sports = (array) $user->favouriteSports;
        $level = $user->skillLevel;

        return $matches
            ->filter(fn (array $m) => $m['status'] === 'Open' && ! $m['isHost'] && ! $m['isJoined'])
            ->filter(fn (array $m) => ! $sports || in_array($m['sport'], $sports, true))
            ->filter(fn (array $m) => ! $level || in_array($m['level'], [$level, 'All Levels'], true))
            ->sortBy(fn (array $m) => $level && $m['level'] !== $level ? 1 : 0) // stable sort
            ->take(self::LIMIT)->pluck('id')->values()->all();
    }
}
