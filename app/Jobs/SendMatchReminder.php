<?php

namespace App\Jobs;

use App\Mail\BookingReminderMail;
use App\Models\MatchParticipant;
use App\Services\BookingService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

/**
 * Reminds one player who joined someone else's social match (the host gets SendBookingReminder).
 * Queued by `php artisan finz:send-booking-reminders`, which has already claimed the reminder.
 */
class SendMatchReminder implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public array $backoff = [60, 180];

    public function __construct(public int $participantID, public int $hoursBefore) {}

    public function handle(): void
    {
        $player = MatchParticipant::with(['user', 'match.booking', 'match.courts.facility', 'match.host'])->find($this->participantID);
        $match = $player?->match;

        // Left, or the match was cancelled or has started since it was scheduled
        if (! $player?->user?->userEmail || ! $match?->booking || $match->matchStatus === 'Cancelled'
            || $match->booking->bookingStatus !== 'Confirmed' || BookingService::startsAt($match->booking)->isPast()) {
            return;
        }

        Mail::to($player->user->userEmail, $player->user->userFullName)->locale($player->user->preferredLocale())
            ->send(new BookingReminderMail($player->user, $match->playableCourts(), $this->hoursBefore, $match));
    }
}
