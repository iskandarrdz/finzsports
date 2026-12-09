<?php

namespace App\Models;

class PricingRule extends MongoModel
{
    protected $table = 'pricing_rules';
    protected $primaryKey = 'ruleID';
    public $timestamps = false;

    protected $fillable = ['facilityType', 'dayGroup', 'startTime', 'endTime', 'hourlyRate'];

    // startTime/endTime are "H:i:s" strings, like Booking
    protected $casts = ['hourlyRate' => 'float'];
}
