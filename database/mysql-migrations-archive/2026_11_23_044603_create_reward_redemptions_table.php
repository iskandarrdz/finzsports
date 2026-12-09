<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A claimed reward = a voucher with a unique code the member shows at the counter.
 * Status: Active (not collected yet) -> Claimed (collected at counter). Expiry is computed from expiresAt.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reward_redemptions', function (Blueprint $table) {
            $table->increments('redemptionID');
            $table->integer('userID');                      // matches users.userID (int(11))
            $table->unsignedInteger('rewardID');
            $table->unsignedInteger('pointsSpent');
            $table->string('voucherCode', 20)->unique();
            $table->enum('status', ['Active', 'Claimed'])->default('Active');
            $table->dateTime('expiresAt');
            $table->dateTime('claimedAt')->nullable();
            $table->integer('claimedBy')->nullable();       // staff userID who handed it over
            $table->dateTime('dateAdded')->useCurrent();
            $table->dateTime('dateUpdated')->useCurrent()->useCurrentOnUpdate();

            $table->foreign('userID')->references('userID')->on('users')->cascadeOnDelete();
            $table->foreign('rewardID')->references('rewardID')->on('rewards');
            $table->foreign('claimedBy')->references('userID')->on('users')->nullOnDelete();
            $table->index(['userID', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reward_redemptions');
    }
};
