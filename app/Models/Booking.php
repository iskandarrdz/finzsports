<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Booking extends MongoModel
{
    protected $table = 'bookings';
    protected $primaryKey = 'bookingID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = [
        'userID', 'facilityID', 'bookingDate', 'startTime', 'endTime',
        'totalAmount', 'transactionID', 'paymentStatus', 'bookingStatus',
    ];

    // bookingDate ("Y-m-d") and startTime/endTime ("H:i:s", may pass 24:00) are kept as strings:
    // zero-padded, so string comparison orders them correctly.
    protected $attributes = ['paymentStatus' => 'Pending', 'bookingStatus' => 'Pending'];

    protected $casts = [
        'userID' => 'integer',
        'facilityID' => 'integer',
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

    /** Excludes bookings paid with a SIMULATED DuitNow payment, so test payments never count as revenue. */
    public function scopeRealMoney($query)
    {
        // $nin also matches bookings without a transactionID
        return $query->whereNotIn('transactionID', Payment::where('isSimulated', true)->pluck('transactionID')->all());
    }

    public function match(): HasOne
    {
        return $this->hasOne(GameMatch::class, 'bookingID', 'bookingID');
    }
}
