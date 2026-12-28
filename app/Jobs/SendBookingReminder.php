<?php

namespace App\Jobs;

use App\Mail\BookingReminderMail;
use App\Models\Booking;
use App\Models\User;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

/**
 * Emails one "your session starts soon" reminder for courts booked together.
 * Queued by `php artisan finz:send-booking-reminders`, which has already claimed the bookings,
 * so this job never decides who gets a reminder, it only re-checks the booking still stands.
 */
class SendBookingReminder implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public array $backoff = [60, 180];

    /** @param  int[]  $bookingIDs  $userID is 0 for a walk-in guest */
    public function __construct(public int $userID, public array $bookingIDs, public int $hoursBefore) {}

    public function handle(): void
    {
        $bookings = Booking::with(['facility', 'match'])
            ->whereIn('bookingID', $this->bookingIDs)
            ->where('bookingStatus', 'Confirmed')
            ->where('paymentStatus', 'Paid')
            ->get();
        $user = $this->userID ? User::find($this->userID) : $bookings->first()?->contact();

        // Cancelled or refunded since it was scheduled, or already started: nothing to remind about
        if (! $user?->userEmail || $bookings->isEmpty() || \App\Services\BookingService::startsAt($bookings->first())->isPast()) {
            return;
        }

        Mail::to($user->userEmail, $user->userFullName)->locale($user->preferredLocale())->send(new BookingReminderMail($user, $bookings, $this->hoursBefore));
    }
}
