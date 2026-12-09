<?php

namespace App\Models;

use Illuminate\Database\Eloquent\SoftDeletes;

class Facility extends MongoModel
{
    // Deleting a court that has booking history only archives it (deletedAt), so past bookings,
    // receipts and reports keep its name. Archived courts disappear from every normal query.
    use SoftDeletes;

    protected $table = 'facilities';
    protected $primaryKey = 'facilityID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';
    const DELETED_AT = 'deletedAt';

    protected $fillable = ['facilityName', 'facilityType', 'location', 'capacity', 'status', 'description'];

    protected $attributes = ['capacity' => 10, 'status' => 'Available'];

    protected $casts = ['capacity' => 'integer'];
}
