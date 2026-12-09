<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One row per Stripe Checkout payment. Linked to its bookings through transactionID
 * (bookings.transactionID already exists). Status: Pending -> Paid | Expired | Cancelled.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->increments('paymentID');
            $table->integer('userID');                          // matches users.userID (int(11))
            $table->string('transactionID', 100)->unique();     // same value as bookings.transactionID
            $table->enum('purpose', ['Booking', 'Match']);
            $table->decimal('amount', 10, 2);
            $table->string('currency', 3)->default('myr');
            $table->string('stripeSessionId', 255)->nullable()->unique();
            $table->string('stripePaymentIntentId', 255)->nullable();
            $table->enum('status', ['Pending', 'Paid', 'Expired', 'Cancelled'])->default('Pending');
            $table->dateTime('expiresAt');                      // court is held until then
            $table->dateTime('paidAt')->nullable();
            $table->dateTime('dateAdded')->useCurrent();
            $table->dateTime('dateUpdated')->useCurrent()->useCurrentOnUpdate();

            $table->foreign('userID')->references('userID')->on('users')->cascadeOnDelete();
            $table->index(['status', 'expiresAt']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
