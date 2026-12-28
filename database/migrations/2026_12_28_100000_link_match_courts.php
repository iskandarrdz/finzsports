<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** A match can now have several courts: every booking of a match carries its matchID. Links existing matches. */
return new class extends Migration
{
    protected $connection = 'mongodb';

    public function up(): void
    {
        $db = DB::connection('mongodb')->getDatabase();
        $bookings = $db->selectCollection('bookings');
        $bookings->createIndex(['matchID' => 1]);

        foreach ($db->selectCollection('matches')->find([], ['projection' => ['matchID' => 1, 'bookingID' => 1]]) as $match) {
            if (isset($match['bookingID'])) {
                $bookings->updateOne(['bookingID' => $match['bookingID']], ['$set' => ['matchID' => $match['matchID']]]);
            }
        }
    }

    public function down(): void
    {
        $bookings = DB::connection('mongodb')->getDatabase()->selectCollection('bookings');
        $bookings->updateMany([], ['$unset' => ['matchID' => '']]);
        $bookings->dropIndex('matchID_1');
    }
};
