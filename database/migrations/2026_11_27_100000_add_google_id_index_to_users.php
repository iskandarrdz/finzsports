<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** One FINZ account per Google account (only accounts that have linked Google carry googleId). */
return new class extends Migration
{
    protected $connection = 'mongodb';

    public function up(): void
    {
        DB::connection('mongodb')->getDatabase()->selectCollection('users')->createIndex(
            ['googleId' => 1],
            ['unique' => true, 'name' => 'googleId_unique', 'partialFilterExpression' => ['googleId' => ['$type' => 'string']]],
        );
    }

    public function down(): void
    {
        DB::connection('mongodb')->getDatabase()->selectCollection('users')->dropIndex('googleId_unique');
    }
};
