<?php

namespace App\Console\Commands;

use App\Jobs\SendBookingReminder;
use App\Jobs\SendMatchReminder;
use App\Models\Booking;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Payment;
use App\Services\BookingService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use MongoDB\BSON\UTCDateTime;

/**
 * Queues booking reminders 24 hours and 2 hours before each paid, confirmed session.
 * Runs every five minutes from the scheduler (routes/console.php).
 *
 * Rules:
 *  - one email per session (courts paid together that start at the same time);
 *  - a reminder is only sent if the booking was paid before its reminder time, so a court booked
 *    3 hours ahead gets the 2-hour reminder but not the 24-hour one (its receipt just went out);
 *  - each booking is claimed atomically (reminder24hSentAt / reminder2hSentAt), so overlapping
 *    runs or retries never send the same reminder twice;
 *  - players who joined a social match get the same reminders, each claimed on their own participant record.
 */
class SendBookingReminders extends Command
{
    protected $signature = 'finz:send-booking-reminders';

    protected $description = 'Email booking reminders 24 hours and 2 hours before paid sessions';

    /** hours before start => field recording that reminder was sent */
    public const REMINDERS = [24 => 'reminder24hSentAt', 2 => 'reminder2hSentAt'];

    public function handle(): int
    {
        $now = now();

        // Sessions starting in the next 24h (after-midnight hours belong to the previous date)
        $bookings = Booking::where('bookingStatus', 'Confirmed')
            ->where('paymentStatus', 'Paid')
            ->whereBetween('bookingDate', [$now->copy()->subDay()->toDateString(), $now->copy()->addDays(2)->toDateString()])
            ->get()
            ->filter(fn (Booking $b) => BookingService::startsAt($b)->between($now, $now->copy()->addHours(24)));

        $paidAt = Payment::whereIn('transactionID', $bookings->pluck('transactionID')->filter()->unique()->values()->all())
            ->where('status', 'Paid')
            ->get()
            ->mapWithKeys(fn (Payment $p) => [$p->transactionID => $p->paidAt]);

        $queued = 0;
        $sessions = $bookings->groupBy(fn (Booking $b) => implode('|', [$b->userID, $b->transactionID ?: 'BKG-'.$b->bookingID, $b->bookingDate, $b->startTime]));

        foreach ($sessions as $session) {
            $start = BookingService::startsAt($session->first());
            $paid = $paidAt[$session->first()->transactionID] ?? Carbon::parse($session->first()->dateUpdated);

            // The 2h reminder covers the last two hours, so only one reminder is ever due at a time
            $hours = $start->lte($now->copy()->addHours(2)) ? 2 : 24;
            $field = self::REMINDERS[$hours];

            if ($session->contains(fn (Booking $b) => $b->{$field} !== null)) {
                continue; // already reminded
            }
            if ($paid && $paid->gt($start->copy()->subHours($hours))) {
                continue; // booked after this reminder was due
            }
            if (! $this->claim($session, $field)) {
                continue;
            }

            SendBookingReminder::dispatch((int) $session->first()->userID, $session->pluck('bookingID')->map('intval')->all(), $hours);
            $queued++;
        }

        $queued += $this->remindPlayers($bookings, $now);

        $this->info("Queued {$queued} booking reminder(s).");

        return self::SUCCESS;
    }

    /** @param  Collection<int, Booking>  $bookings  paid, confirmed bookings starting in the next 24 hours */
    private function remindPlayers(Collection $bookings, Carbon $now): int
    {
        $matches = GameMatch::with('booking')
            ->whereIn('bookingID', $bookings->pluck('bookingID')->values()->all())
            ->where('matchStatus', '!=', 'Cancelled')
            ->get()->keyBy('matchID');

        $queued = 0;
        foreach (MatchParticipant::whereIn('matchID', $matches->keys()->all())->get() as $player) {
            $match = $matches[$player->matchID];
            if ($player->userID === $match->hostUserID) {
                continue; // reminded about the booking itself
            }

            $start = BookingService::startsAt($match->booking);
            $hours = $start->lte($now->copy()->addHours(2)) ? 2 : 24;
            $field = self::REMINDERS[$hours];

            if ($player->{$field} !== null
                || $player->joinDate->gt($start->copy()->subHours($hours)) // joined after this reminder was due
                || ($hours === 24 && $start->lt($now->copy()->addHours(20)))) { // too late to say "tomorrow"
                continue;
            }

            $claimed = MatchParticipant::query()->getQuery()
                ->where('participantID', $player->participantID)
                ->whereNull($field)
                ->update([$field => new UTCDateTime(now())]) > 0;
            if ($claimed) {
                SendMatchReminder::dispatch($player->participantID, $hours);
                $queued++;
            }
        }

        return $queued;
    }

    /** Atomically marks the session's bookings as reminded; false if another run got there first. */
    private function claim(Collection $session, string $field): bool
    {
        return Booking::query()->getQuery()
            ->whereIn('bookingID', $session->pluck('bookingID')->all())
            ->whereNull($field)
            ->update([$field => new UTCDateTime(now())]) > 0;
    }
}
