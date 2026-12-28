<?php

namespace App\Mail;

use App\Models\GameMatch;
use App\Models\User;
use App\Services\BookingService;
use Carbon\Carbon;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/** New social matches that fit the member's sport and skill level. */
class MatchAlertMail extends Mailable
{
    /** @param  Collection<int, GameMatch>  $matches */
    public function __construct(public User $user, public Collection $matches) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->matches->count() === 1
            ? __('New :sport match for you: :title', ['sport' => __(self::sport($this->matches[0])), 'title' => $this->matches[0]->displayTitle()])
            : __(':n new matches for you', ['n' => $this->matches->count()]));
    }

    public function content(): Content
    {
        return new Content(view: 'emails.match-alert', with: [
            'items' => $this->matches->map(fn (GameMatch $m) => [
                'id' => $m->matchID,
                'title' => $m->displayTitle(),
                'sport' => __(self::sport($m)),
                'level' => __($m->skillLevel),
                'host' => Str::title(strtolower($m->host?->userFullName ?? '')),
                'courts' => $m->courtNames(),
                'when' => Carbon::parse($m->booking->bookingDate)->translatedFormat('l, d M Y').' · '.BookingService::displayTime($m->booking->startTime).' – '.BookingService::displayTime($m->booking->endTime),
                'slots' => $m->requiredPlayers - $m->currentPlayersCount,
                'description' => $m->description ? Str::limit($m->description, 160) : null,
            ])->all(),
        ]);
    }

    private static function sport(GameMatch $m): string
    {
        return BookingService::sportOf($m->booking->facility?->facilityType ?? '');
    }
}
