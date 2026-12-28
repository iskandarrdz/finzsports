<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;

/**
 * Maps the `matches` table. Named GameMatch because `match` is a reserved word in PHP.
 */
class GameMatch extends MongoModel
{
    protected $table = 'matches';
    protected $primaryKey = 'matchID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = [
        'bookingID', 'hostUserID', 'matchTitle', 'skillLevel', 'requiredPlayers',
        'currentPlayersCount', 'costPerPlayer', 'description', 'matchStatus',
    ];

    protected $attributes = ['skillLevel' => 'All Levels', 'currentPlayersCount' => 1, 'matchStatus' => 'Open'];

    protected $casts = [
        'matchID' => 'integer',
        'bookingID' => 'integer',
        'hostUserID' => 'integer',
        'requiredPlayers' => 'integer',
        'currentPlayersCount' => 'integer',
        'costPerPlayer' => 'float',
    ];

    /** Host-given name, or "{Sport} Session" for matches created before titles existed. */
    public function displayTitle(): string
    {
        if ($this->matchTitle) {
            return $this->matchTitle;
        }
        $type = $this->booking?->facility?->facilityType;

        return __(':sport Session', ['sport' => $type ? \App\Services\BookingService::sportOf($type) : __('Social')]);
    }

    /** Paid for, not cancelled, not started and not full. */
    public function isJoinable(): bool
    {
        return $this->matchStatus !== 'Cancelled'
            && $this->booking?->paymentStatus === 'Paid' && $this->booking->bookingStatus !== 'Cancelled'
            && $this->currentPlayersCount < $this->requiredPlayers
            && \App\Services\BookingService::startsAt($this->booking)->isFuture();
    }

    /** The match's main court: sets its date and time, which all its courts share. */
    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'bookingID', 'bookingID');
    }

    /** Every court booked for this match, including the main one. */
    public function courts(): HasMany
    {
        return $this->hasMany(Booking::class, 'matchID', 'matchID');
    }

    /** Courts the match is played on: those staff cancelled are left out, unless all were. */
    public function playableCourts(): Collection
    {
        $courts = $this->courts->sortBy('facilityID')->values();
        $active = $courts->where('bookingStatus', '!=', 'Cancelled')->values();

        return $active->isNotEmpty() ? $active : $courts;
    }

    /** "Badminton Court 1, Badminton Court 2" */
    public function courtNames(): string
    {
        return $this->playableCourts()->map(fn (Booking $b) => $b->facility?->facilityName)->filter()->implode(', ');
    }

    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'hostUserID', 'userID');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(MatchParticipant::class, 'matchID', 'matchID');
    }
}
