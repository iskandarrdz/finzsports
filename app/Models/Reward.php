<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Reward extends MongoModel
{
    protected $table = 'rewards';
    protected $primaryKey = 'rewardID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = ['rewardName', 'description', 'category', 'pointsCost', 'validDays', 'stock', 'isActive'];

    protected $attributes = ['validDays' => 30, 'isActive' => true];

    protected $casts = [
        'rewardID' => 'integer',
        'pointsCost' => 'integer',
        'validDays' => 'integer',
        'stock' => 'integer',
        'isActive' => 'boolean',
    ];
}
