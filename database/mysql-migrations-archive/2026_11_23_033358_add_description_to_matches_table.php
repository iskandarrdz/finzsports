<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('matches', 'description')) {
            Schema::table('matches', function (Blueprint $table) {
                $table->string('description', 500)->nullable()->after('costPerPlayer');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('matches', 'description')) {
            Schema::table('matches', function (Blueprint $table) {
                $table->dropColumn('description');
            });
        }
    }
};
