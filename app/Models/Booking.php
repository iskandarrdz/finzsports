<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Booking extends MongoModel
{
    protected $table = 'bookings';
    protected $primaryKey = 'bookingID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = [
        'userID', 'facilityID', 'bookingDate', 'startTime', 'endTime',
        'matchID', // set on every court of a social match
        'totalAmount', 'transactionID', 'paymentStatus', 'bookingStatus',
        'guestName', 'guestPhone', 'guestEmail', // walk-in without an account: userID is null
    ];

    // bookingDate ("Y-m-d") and startTime/endTime ("H:i:s", may pass 24:00) are kept as strings:
    // zero-padded, so string comparison orders them correctly.
    protected $attributes = ['paymentStatus' => 'Pending', 'bookingStatus' => 'Pending'];

    protected $casts = [
        'userID' => 'integer',
        'facilityID' => 'integer',
        'matchID' => 'integer',
        'totalAmount' => 'float',
        // set once by `php artisan finz:send-booking-reminders`
        'reminder24hSentAt' => 'datetime',
        'reminder2hSentAt' => 'datetime',
        // staff actions (admin portal)
        'checkedInAt' => 'datetime',
        'cancelledAt' => 'datetime',
    ];

    public function facility(): BelongsTo
    {
        // withTrashed: an archived court still names its past bookings
        return $this->belongsTo(Facility::class, 'facilityID', 'facilityID')->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'userID', 'userID');
    }

    /** Booked at the counter for someone without an account. */
    public function isGuest(): bool
    {
        return $this->userID === null && (bool) $this->guestName;
    }

    /**
     * Who the booking is for: the member, or for a guest an unsaved User holding just their
     * contact details, so receipts and emails treat both the same way. Never save() it.
     */
    public function contact(): ?User
    {
        return $this->isGuest()
            ? new User(['userFullName' => $this->guestName, 'userEmail' => $this->guestEmail, 'userPhone' => $this->guestPhone])
            : $this->user;
    }

    /** Excludes bookings paid with an old simulated test payment, so those never count as revenue. */
    public function scopeRealMoney($query)
    {
        // $nin also matches bookings without a transactionID
        return $query->whereNotIn('transactionID', Payment::where('isSimulated', true)->pluck('transactionID')->all());
    }

    /** The social match played on this court, if any (a match can have several courts). */
    public function match(): BelongsTo
    {
        return $this->belongsTo(GameMatch::class, 'matchID', 'matchID');
    }
}
