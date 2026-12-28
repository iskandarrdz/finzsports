<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MatchParticipant extends MongoModel
{
    protected $table = 'match_participants';
    protected $primaryKey = 'participantID';

    // Only has joinDate (set on create), no updated column.
    public $timestamps = false;

    protected $fillable = ['matchID', 'userID', 'paymentStatus'];

    protected $attributes = ['paymentStatus' => 'Pending'];

    protected $casts = ['matchID' => 'integer', 'userID' => 'integer', 'joinDate' => 'datetime',
        'reminder24hSentAt' => 'datetime', 'reminder2hSentAt' => 'datetime']; // set by `php artisan finz:send-booking-reminders`

    protected static function booted(): void
    {
        static::creating(fn (self $p) => $p->joinDate ??= now());
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'userID', 'userID');
    }

    public function match(): BelongsTo
    {
        return $this->belongsTo(GameMatch::class, 'matchID', 'matchID');
    }
}
