<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Payment extends MongoModel
{
    protected $table = 'payments';
    protected $primaryKey = 'paymentID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = [
        'userID', 'transactionID', 'purpose', 'amount', 'currency',
        'stripeSessionId', 'stripePaymentIntentId', 'status', 'expiresAt', 'paidAt',
        // DuitNow QR (second gateway)
        'gateway', 'providerRef', 'providerTxnRef', 'qrPayload', 'isSimulated',
    ];

    protected $attributes = ['gateway' => 'Stripe', 'currency' => 'myr', 'isSimulated' => false, 'status' => 'Pending'];

    protected $casts = [
        'paymentID' => 'integer',
        'userID' => 'integer',
        'amount' => 'float',
        'expiresAt' => 'datetime',
        'paidAt' => 'datetime',
        'isSimulated' => 'boolean',
        'receiptEmailedAt' => 'datetime', // set once by App\Jobs\SendPaymentReceipt
    ];

    /** The bookings paid for by this payment (one per court). */
    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'transactionID', 'transactionID');
    }
}
