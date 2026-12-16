<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Payment extends MongoModel
{
    protected $table = 'payments';
    protected $primaryKey = 'paymentID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = [
        'userID', 'transactionID', 'purpose', 'amount', 'currency',
        'stripeSessionId', 'stripePaymentIntentId', 'status', 'expiresAt', 'paidAt',
        'paymentMethod', 'bank', 'bankReference', // Stripe: card / fpx..., and the FPX bank + bank transaction ID
        'gateway', 'providerRef', 'providerTxnRef', // Counter (walk-in): how it was paid + slip number
        'isSimulated', // old test payments only, never counted as revenue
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

    /** How it was paid, as shown to members and on receipts. */
    public function methodLabel(): string
    {
        return match (true) {
            $this->gateway === 'Counter' => __('Counter').' ('.__($this->providerRef ?: 'Cash').')', // walk-in booked by staff
            $this->gateway === 'DuitNow' => 'DuitNow QR', // old test payments
            $this->paymentMethod === 'fpx' => __('Online Banking (FPX)'),
            in_array($this->paymentMethod, [null, 'card'], true) => __('Card (Stripe)'),
            default => Str::headline($this->paymentMethod),
        };
    }

    /** The bookings paid for by this payment (one per court). */
    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'transactionID', 'transactionID');
    }
}
