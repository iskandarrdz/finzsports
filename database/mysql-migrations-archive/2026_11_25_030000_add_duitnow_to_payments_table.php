<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds a second payment gateway (DuitNow QR) next to Stripe. Additive only:
 * existing rows default to gateway = 'Stripe' and keep working unchanged.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            if (! Schema::hasColumn('payments', 'gateway')) {
                $table->string('gateway', 20)->default('Stripe')->after('purpose')->index();
            }
            if (! Schema::hasColumn('payments', 'providerRef')) {
                $table->string('providerRef', 191)->nullable()->after('stripePaymentIntentId'); // provider's QR / order id
            }
            if (! Schema::hasColumn('payments', 'providerTxnRef')) {
                $table->string('providerTxnRef', 191)->nullable()->unique()->after('providerRef'); // provider's settled transaction id (dedupe)
            }
            if (! Schema::hasColumn('payments', 'qrPayload')) {
                $table->text('qrPayload')->nullable()->after('providerTxnRef');
            }
            if (! Schema::hasColumn('payments', 'isSimulated')) {
                $table->boolean('isSimulated')->default(false)->after('qrPayload');
            }
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            foreach (['isSimulated', 'qrPayload', 'providerTxnRef', 'providerRef', 'gateway'] as $col) {
                if (Schema::hasColumn('payments', $col)) {
                    if ($col === 'providerTxnRef') {
                        $table->dropUnique(['providerTxnRef']);
                    }
                    if ($col === 'gateway') {
                        $table->dropIndex(['gateway']);
                    }
                    $table->dropColumn($col);
                }
            }
        });
    }
};
