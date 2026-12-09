<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('matches', 'matchTitle')) {
            Schema::table('matches', function (Blueprint $table) {
                $table->string('matchTitle', 60)->nullable()->after('hostUserID');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('matches', 'matchTitle')) {
            Schema::table('matches', function (Blueprint $table) {
                $table->dropColumn('matchTitle');
            });
        }
    }
};
