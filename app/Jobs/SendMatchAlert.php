<?php

namespace App\Jobs;

use App\Mail\MatchAlertMail;
use App\Models\GameMatch;
use App\Models\User;
use App\Services\BookingService;
use App\Services\MatchRecommender;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

/** One "new matches for you" email. Queued by `php artisan finz:send-match-alerts`. */
class SendMatchAlert implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public array $backoff = [60, 180];

    /** @param  int[]  $matchIDs */
    public function __construct(public int $userID, public array $matchIDs) {}

    public function handle(): void
    {
        $member = User::find($this->userID);
        if (! $member?->userEmail || ! MatchRecommender::wantsAlerts($member)) {
            return; // switched off in the meantime
        }

        // Filled up, cancelled or joined in the meantime: leave it out
        $matches = MatchRecommender::alertable($member, GameMatch::with(['booking.facility', 'courts.facility', 'host', 'participants'])
            ->whereIn('matchID', $this->matchIDs)->get())
            ->sortBy(fn (GameMatch $m) => BookingService::startsAt($m->booking)->timestamp)->values();

        if ($matches->isNotEmpty()) {
            Mail::to($member->userEmail, $member->userFullName)->locale($member->preferredLocale())->send(new MatchAlertMail($member, $matches));
        }
    }
}
