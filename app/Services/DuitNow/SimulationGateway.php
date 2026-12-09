<?php

namespace App\Services\DuitNow;

use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * LOCAL TEST MODE ONLY. Stands in for a real DuitNow QR provider until credentials exist.
 *
 * - The QR it returns is deliberately NOT an EMVCo/DuitNow payload, so no banking app can pay it.
 * - "Payment" happens only when the member presses "Simulate payment", which sends a callback
 *   signed with DUITNOW_SIMULATION_SECRET through the same webhook path a real provider would use.
 * - Every payment it touches is stored with isSimulated = true (internal flag; the user chose not to label it in the UI or receipts).
 */
class SimulationGateway implements DuitNowGateway
{
    public const SIGNATURE_HEADER = 'X-Finz-Simulation-Signature';

    public function __construct(private readonly string $secret) {}

    public function name(): string
    {
        return 'simulation';
    }

    public function isSimulation(): bool
    {
        return true;
    }

    public function createQr(Payment $payment): array
    {
        $ref = 'DNQR-'.Str::upper(Str::random(12));

        return [
            'providerRef' => $ref,
            // Plain text (not an EMVCo DuitNow payload): bank apps can't pay it; payment is confirmed in the app.
            'qrPayload' => "FINZ SPORTS\nRef: {$payment->transactionID}\nAmount: RM ".number_format($payment->amount, 2)."\nQR: {$ref}",
        ];
    }

    public function verifyWebhook(Request $request): ?array
    {
        $signature = (string) $request->header(self::SIGNATURE_HEADER);
        $body = $request->getContent();

        if ($signature === '' || ! hash_equals($this->sign($body), $signature)) {
            return null;
        }

        $data = json_decode($body, true);
        if (! is_array($data) || empty($data['reference']) || empty($data['providerTxnRef']) || ! isset($data['amount'])) {
            return null;
        }

        return [
            'event' => (string) ($data['event'] ?? ''),
            'reference' => (string) $data['reference'],
            'providerRef' => isset($data['providerRef']) ? (string) $data['providerRef'] : null,
            'providerTxnRef' => (string) $data['providerTxnRef'],
            'amount' => (string) $data['amount'],
            'currency' => strtoupper((string) ($data['currency'] ?? '')),
        ];
    }

    public function queryStatus(Payment $payment): ?array
    {
        return null; // nothing to ask: simulated payments only arrive via the signed callback
    }

    /** Body of a simulated "payment succeeded" callback, plus its signature. */
    public function simulatedCallback(Payment $payment): array
    {
        $body = json_encode([
            'event' => 'payment.succeeded',
            'reference' => $payment->transactionID,
            'providerRef' => $payment->providerRef,
            'providerTxnRef' => 'DNTXN-'.Str::upper(Str::random(16)),
            'amount' => number_format((float) $payment->amount, 2, '.', ''),
            'currency' => strtoupper($payment->currency),
            'simulated' => true,
        ]);

        return [$body, $this->sign($body)];
    }

    private function sign(string $body): string
    {
        return hash_hmac('sha256', $body, $this->secret);
    }
}
