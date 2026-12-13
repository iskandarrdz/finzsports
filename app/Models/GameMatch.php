<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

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

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'bookingID', 'bookingID');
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
