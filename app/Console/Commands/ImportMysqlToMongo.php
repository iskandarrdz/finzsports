<?php

namespace App\Console\Commands;

use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use MongoDB\BSON\UTCDateTime;

/**
 * One-time copy of the old MySQL database (finzsports_db) into MongoDB.
 *
 * Keeps every numeric ID, converts column types (decimals -> numbers, tinyint(1) -> booleans,
 * datetimes -> dates; DATE/TIME stay "Y-m-d"/"H:i:s" strings), and sets the ID counters so new
 * records continue after the old AUTO_INCREMENT values. Login tokens are not copied: members
 * simply sign in again.
 *
 *   php artisan mongo:import-mysql           refuses if MongoDB already has data
 *   php artisan mongo:import-mysql --fresh   empties the collections first
 */
class ImportMysqlToMongo extends Command
{
    protected $signature = 'mongo:import-mysql {--fresh : Empty the MongoDB collections before importing}';

    protected $description = 'Copy all FINZ Sports data from MySQL into MongoDB';

    /** Table => primary key. */
    private const TABLES = [
        'users' => 'userID',
        'facilities' => 'facilityID',
        'pricing_rules' => 'ruleID',
        'bookings' => 'bookingID',
        'matches' => 'matchID',
        'match_participants' => 'participantID',
        'payments' => 'paymentID',
        'rewards' => 'rewardID',
        'reward_redemptions' => 'redemptionID',
    ];

    public function handle(): int
    {
        $mysql = DB::connection('mysql');
        $mongo = DB::connection('mongodb')->getDatabase();

        $existing = collect(array_keys(self::TABLES))->filter(fn ($t) => $mongo->selectCollection($t)->countDocuments() > 0);
        if ($existing->isNotEmpty() && ! $this->option('fresh')) {
            $this->error('MongoDB already has data in: '.$existing->implode(', ').'. Re-run with --fresh to replace it.');

            return self::FAILURE;
        }

        $autoIncrement = collect($mysql->select(
            'select table_name as t, auto_increment as ai from information_schema.tables where table_schema = database()'
        ))->pluck('ai', 't');

        foreach (self::TABLES as $table => $key) {
            $types = collect($mysql->select("SHOW COLUMNS FROM `$table`"))->pluck('Type', 'Field');
            $docs = $mysql->table($table)->orderBy($key)->get()
                ->map(fn ($row) => $this->document((array) $row, $types->all()))
                ->all();

            $collection = $mongo->selectCollection($table);
            $collection->deleteMany([]);
            if ($docs) {
                $collection->insertMany($docs);
            }

            // New IDs continue where MySQL's AUTO_INCREMENT left off (never reusing a deleted ID)
            $last = max((int) $mysql->table($table)->max($key), (int) ($autoIncrement[$table] ?? 1) - 1);
            $mongo->selectCollection('counters')->updateOne(['_id' => $table], ['$set' => ['seq' => $last]], ['upsert' => true]);

            $copied = $collection->countDocuments();
            $this->line(sprintf('  %-20s %4d rows -> %4d documents (next ID %d)', $table, count($docs), $copied, $last + 1));
            if ($copied !== count($docs)) {
                $this->error("Count mismatch for $table");

                return self::FAILURE;
            }
        }

        // Members whose points were NULL in MySQL start from 0, so $inc works
        $mongo->selectCollection('users')->updateMany(['rewardPoints' => null], ['$set' => ['rewardPoints' => 0]]);

        $this->info('Import complete. MySQL was only read, not changed.');

        return self::SUCCESS;
    }

    /** @param array<string, string> $types column => MySQL type, e.g. "decimal(10,2)" */
    private function document(array $row, array $types): array
    {
        foreach ($row as $column => $value) {
            $row[$column] = $value === null ? null : $this->convert($value, strtolower($types[$column] ?? 'varchar'));
        }

        return $row;
    }

    private function convert(mixed $value, string $type): mixed
    {
        return match (true) {
            $type === 'tinyint(1)' => (bool) $value,
            (bool) preg_match('/^(tiny|small|medium|big)?int/', $type) => (int) $value,
            (bool) preg_match('/^(decimal|float|double)/', $type) => (float) $value,
            (bool) preg_match('/^(datetime|timestamp)/', $type) => str_starts_with((string) $value, '0000')
                ? null
                : new UTCDateTime(Carbon::parse($value, config('app.timezone'))),
            default => (string) $value, // varchar, text, enum, DATE ("Y-m-d"), TIME ("H:i:s")
        };
    }
}
