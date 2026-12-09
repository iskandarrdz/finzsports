<?php

namespace App\Models;

use App\Models\Concerns\UsesIntegerKeys;
use MongoDB\Laravel\Eloquent\Model;

/** Base for every app model: stored in MongoDB, addressed by the numeric ID field (bookingID, ...). */
abstract class MongoModel extends Model
{
    use UsesIntegerKeys;

    protected $connection = 'mongodb';
}
