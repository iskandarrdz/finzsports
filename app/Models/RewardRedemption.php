<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A voucher created when a member claims a reward.
 */
class RewardRedemption extends MongoModel
{
    protected $table = 'reward_redemptions';
    protected $primaryKey = 'redemptionID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = ['userID', 'rewardID', 'pointsSpent', 'voucherCode', 'status', 'expiresAt', 'claimedAt', 'claimedBy'];

    protected $attributes = ['status' => 'Active'];

    protected $casts = [
        'redemptionID' => 'integer',
        'userID' => 'integer',
        'rewardID' => 'integer',
        'pointsSpent' => 'integer',
        'claimedBy' => 'integer',
        'expiresAt' => 'datetime',
        'claimedAt' => 'datetime',
        'dateAdded' => 'datetime',
    ];

    public function reward(): BelongsTo
    {
        return $this->belongsTo(Reward::class, 'rewardID', 'rewardID');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'userID', 'userID');
    }

    /** Active / Claimed / Expired (expired = never collected before expiresAt). */
    public function displayStatus(): string
    {
        if ($this->status === 'Claimed') {
            return 'Claimed';
        }

        return $this->expiresAt->isPast() ? 'Expired' : 'Active';
    }

    /** Voucher shape shared by the member and counter APIs. */
    public function toVoucher(): array
    {
        return [
            'id' => $this->redemptionID,
            'code' => $this->voucherCode,
            'rewardName' => $this->reward->rewardName,
            'description' => $this->reward->description,
            'category' => $this->reward->category,
            'pointsSpent' => $this->pointsSpent,
            'status' => $this->displayStatus(),
            'claimedOn' => $this->dateAdded?->translatedFormat('M d, Y H:i'),
            'expiresOn' => $this->expiresAt->translatedFormat('M d, Y H:i'),
            'collectedOn' => $this->claimedAt?->translatedFormat('M d, Y H:i'),
        ];
    }
}
