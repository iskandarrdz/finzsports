<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * MongoDB has no tables or columns to create: collections appear on first insert.
 * What it needs are the indexes that MySQL's primary/unique keys used to give us.
 * Unique indexes on optional fields only cover documents where the field is set.
 */
return new class extends Migration
{
    protected $connection = 'mongodb';

    private const INDEXES = [
        'users' => [
            [['userID' => 1], ['unique' => true]],
            [['username' => 1], ['unique' => true]],
            [['userEmail' => 1], ['unique' => true]],
        ],
        'facilities' => [
            [['facilityID' => 1], ['unique' => true]],
            [['facilityType' => 1]],
        ],
        'pricing_rules' => [
            [['ruleID' => 1], ['unique' => true]],
            [['facilityType' => 1, 'dayGroup' => 1, 'startTime' => 1]],
        ],
        'bookings' => [
            [['bookingID' => 1], ['unique' => true]],
            [['bookingDate' => 1, 'startTime' => 1]],
            [['userID' => 1]],
            [['facilityID' => 1]],
            [['transactionID' => 1]],
        ],
        'matches' => [
            [['matchID' => 1], ['unique' => true]],
            [['bookingID' => 1], ['unique' => true, 'partialFilterExpression' => ['bookingID' => ['$type' => 'number']]]],
            [['hostUserID' => 1]],
        ],
        'match_participants' => [
            [['participantID' => 1], ['unique' => true]],
            [['matchID' => 1, 'userID' => 1]],
            [['userID' => 1]],
        ],
        'payments' => [
            [['paymentID' => 1], ['unique' => true]],
            [['transactionID' => 1], ['unique' => true]],
            [['stripeSessionId' => 1], ['unique' => true, 'partialFilterExpression' => ['stripeSessionId' => ['$type' => 'string']]]],
            [['providerTxnRef' => 1], ['unique' => true, 'partialFilterExpression' => ['providerTxnRef' => ['$type' => 'string']]]],
            [['status' => 1, 'expiresAt' => 1]],
            [['userID' => 1]],
        ],
        'rewards' => [
            [['rewardID' => 1], ['unique' => true]],
        ],
        'reward_redemptions' => [
            [['redemptionID' => 1], ['unique' => true]],
            [['voucherCode' => 1], ['unique' => true]],
            [['userID' => 1]],
        ],
        'personal_access_tokens' => [
            [['token' => 1], ['unique' => true]],
            [['tokenable_type' => 1, 'tokenable_id' => 1]],
            [['expires_at' => 1]],
        ],
    ];

    public function up(): void
    {
        $db = DB::connection('mongodb')->getDatabase();

        foreach (self::INDEXES as $collection => $indexes) {
            foreach ($indexes as $index) {
                $db->selectCollection($collection)->createIndex($index[0], $index[1] ?? []);
            }
        }
    }

    public function down(): void
    {
        $db = DB::connection('mongodb')->getDatabase();

        foreach (array_keys(self::INDEXES) as $collection) {
            $db->selectCollection($collection)->dropIndexes();
        }
    }
};
