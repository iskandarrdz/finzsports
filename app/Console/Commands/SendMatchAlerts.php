<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\MatchController;
use App\Jobs\SendMatchAlert;
use App\Models\User;
use App\Services\MatchRecommender;
use Illuminate\Console\Command;
use MongoDB\BSON\UTCDateTime;

/**
 * Emails members about new social matches that fit their sport and level. Runs every five minutes.
 *
 * Rules:
 *  - only members who turned on "Email me about new matches", with a verified email;
 *  - a match is new once its courts are paid, and only if that was after the switch was turned on;
 *  - at most one email a day per member: matches that open in between are listed together in the next one;
 *  - each email is claimed atomically (matchAlertSentAt), so overlapping runs never send it twice.
 */
class SendMatchAlerts extends Command
{
    protected $signature = 'finz:send-match-alerts';

    protected $description = 'Email members about new social matches that fit their sport and skill level';

    public function handle(): int
    {
        $now = now();
        $dayAgo = $now->copy()->subDay();
        $queued = 0;

        $members = User::where('emailNewMatches', true)->get()
            ->filter(fn (User $u) => MatchRecommender::wantsAlerts($u) && $u->hasVerifiedEmail())
            ->filter(fn (User $u) => $u->matchAlertSentAt === null || $u->matchAlertSentAt->lte($dayAgo));

        [$matches, $paidAt] = $members->isEmpty() ? [collect(), collect()] : MatchController::openWithPaidTimes();

        foreach ($members as $member) {
            $since = collect([$member->matchAlertsOnAt, $member->matchAlertSentAt])->filter()->max();
            $new = MatchRecommender::alertable($member, $matches)->filter(fn ($m) => isset($paidAt[$m->matchID]) && ($since === null || $paidAt[$m->matchID]->gt($since)));
            if ($new->isEmpty()) {
                continue;
            }

            $claimed = User::query()->getQuery()
                ->where('userID', $member->userID)
                ->where(fn ($q) => $q->whereNull('matchAlertSentAt')->orWhere('matchAlertSentAt', '<=', new UTCDateTime($dayAgo)))
                ->update(['matchAlertSentAt' => new UTCDateTime($now)]) > 0;
            if ($claimed) {
                SendMatchAlert::dispatch($member->userID, $new->pluck('matchID')->all());
                $queued++;
            }
        }

        $this->info("Queued {$queued} match alert(s).");

        return self::SUCCESS;
    }
}
