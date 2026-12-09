<?php

namespace App\Services\DuitNow;

use App\Models\Payment;
use Illuminate\Http\Request;

/**
 * One DuitNow QR provider (acquirer / payment gateway).
 *
 * A real driver must be written from the chosen provider's OFFICIAL API documentation:
 * how to create a dynamic QR, how its webhook is signed, and (optionally) how to query status.
 * Until then only SimulationGateway exists, and it never touches real money.
 */
interface DuitNowGateway
{
    /** Short name stored with the payment, e.g. "simulation". */
    public function name(): string;

    /** True when payments through this driver are NOT real transactions. */
    public function isSimulation(): bool;

    /**
     * Ask the provider for a dynamic QR for exactly this amount and reference.
     *
     * @return array{providerRef: string, qrPayload: string}
     */
    public function createQr(Payment $payment): array;

    /**
     * Verify a server-to-server callback (signature / authenticity) and normalise it.
     * Return null when the request is not authentic.
     *
     * @return array{event: string, reference: string, providerRef: ?string, providerTxnRef: string, amount: string, currency: string}|null
     */
    public function verifyWebhook(Request $request): ?array;

    /**
     * Optional fallback: ask the provider directly whether this QR was paid (same shape as
     * verifyWebhook()), or null if the provider has no such API / nothing new.
     */
    public function queryStatus(Payment $payment): ?array;
}
