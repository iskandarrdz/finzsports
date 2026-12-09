<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Reward catalog: items members can claim with their points
 * (food & beverages, equipment rental, merchandise, court time), collected at the counter.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rewards', function (Blueprint $table) {
            $table->increments('rewardID');
            $table->string('rewardName', 100);
            $table->string('description', 255)->nullable();
            $table->enum('category', ['Food & Beverage', 'Equipment', 'Merchandise', 'Court']);
            $table->unsignedInteger('pointsCost');
            $table->unsignedSmallInteger('validDays')->default(30); // voucher validity after claiming
            $table->unsignedInteger('stock')->nullable();           // null = unlimited
            $table->boolean('isActive')->default(true);
            $table->dateTime('dateAdded')->useCurrent();
            $table->dateTime('dateUpdated')->useCurrent()->useCurrentOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rewards');
    }
};
