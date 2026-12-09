<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use MongoDB\BSON\UTCDateTime;

/**
 * Email verification + email notifications:
 *  - accounts that existed before verification was introduced are treated as verified, so
 *    current members and staff keep booking exactly as before (new sign-ups must verify);
 *  - indexes for the queue (`jobs`, `failed_jobs`) and for the reminder sweep.
 */
return new class extends Migration
{
    protected $connection = 'mongodb';

    public function up(): void
    {
        $db = DB::connection('mongodb')->getDatabase();

        $db->selectCollection('users')->updateMany(
            ['email_verified_at' => ['$exists' => false]],
            ['$set' => ['email_verified_at' => new UTCDateTime(now())]],
        );

        $db->selectCollection('jobs')->createIndex(['queue' => 1, 'reserved' => 1, 'available_at' => 1]);
        $db->selectCollection('failed_jobs')->createIndex(['uuid' => 1], ['unique' => true]);
        $db->selectCollection('bookings')->createIndex(['bookingStatus' => 1, 'paymentStatus' => 1, 'bookingDate' => 1]);
    }

    public function down(): void
    {
        // Verification dates are left in place: removing them would lock members out of booking.
        $db = DB::connection('mongodb')->getDatabase();
        $db->selectCollection('bookings')->dropIndex('bookingStatus_1_paymentStatus_1_bookingDate_1');
    }
};
