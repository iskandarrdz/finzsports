<?php

namespace App\Mail;

use App\Models\Booking;
use App\Models\User;
use App\Services\BookingService;
use Carbon\Carbon;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Collection;

/** "Your session starts in 24 hours / 2 hours" for courts booked together. */
class BookingReminderMail extends Mailable
{
    /** @param  Collection<int, Booking>  $bookings */
    public function __construct(public User $user, public Collection $bookings, public int $hoursBefore) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->hoursBefore >= 24
            ? __('Reminder: your FINZ Sports session starts tomorrow')
            : __('Reminder: your FINZ Sports session starts in 2 hours'));
    }

    public function content(): Content
    {
        $first = $this->bookings->first();
        $match = $this->bookings->first(fn (Booking $b) => $b->match !== null)?->match;

        return new Content(view: 'emails.reminder', with: [
            'when' => $this->hoursBefore >= 24 ? __('in about 24 hours') : __('in about 2 hours'),
            'date' => Carbon::parse($first->bookingDate)->translatedFormat('l, d M Y'),
            'time' => BookingService::displayTime($first->startTime).' – '.BookingService::displayTime($first->endTime),
            'startsAt' => BookingService::startsAt($first)->translatedFormat('D, d M Y · H:i'),
            'matchTitle' => $match?->matchTitle,
            'txnID' => $first->transactionID,
            'courts' => $this->bookings->map(fn (Booking $b) => [
                'ref' => 'BKG-'.str_pad($b->bookingID, 4, '0', STR_PAD_LEFT),
                'court' => $b->facility?->facilityName ?? __('Court'),
                'sport' => BookingService::sportOf($b->facility?->facilityType ?? ''),
                'location' => $b->facility?->location,
            ])->values()->all(),
        ]);
    }
}
