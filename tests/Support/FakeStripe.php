<?php

namespace Tests\Support;

use Stripe\HttpClient\ClientInterface;

/** Stands in for Stripe's API (Stripe\ApiRequestor::setHttpClient), so the real PaymentService is tested. */
class FakeStripe implements ClientInterface
{
    public array $sessions = [];
    public array $intents = [];
    /** Parameters of every checkout that was created. */
    public array $created = [];
    public bool $fpxEnabled = true;

    public function request($method, $absUrl, $headers, $params, $hasFile, $apiMode = 'v1', $maxNetworkRetries = null)
    {
        $path = preg_replace('#^https://[^/]+/v1/#', '', strtok($absUrl, '?'));

        if ($method === 'post' && $path === 'checkout/sessions') {
            if (isset($params['payment_method_types'])) { // removed by Stripe in 2026-09-30.endive
                return $this->reply(['error' => ['type' => 'invalid_request_error', 'message' => 'payment_method_types is no longer supported.']], 400);
            }
            $enabled = $this->fpxEnabled ? ['card', 'fpx'] : ['card'];
            $this->created[] = $params;
            $id = 'cs_test_'.count($this->created);

            return $this->reply($this->sessions[$id] = [
                'id' => $id, 'object' => 'checkout.session', 'url' => "https://checkout.test/$id",
                'status' => 'open', 'payment_status' => 'unpaid', 'payment_intent' => null,
                'payment_method_types' => array_values(array_intersect($enabled, $params['allowed_payment_method_types'] ?? $enabled)),
            ]);
        }
        if (preg_match('#^checkout/sessions/(\w+)/expire$#', $path, $m)) {
            $this->sessions[$m[1]]['status'] = 'expired';

            return $this->reply($this->sessions[$m[1]]);
        }
        if (preg_match('#^checkout/sessions/(\w+)$#', $path, $m)) {
            return $this->reply($this->sessions[$m[1]]);
        }
        if (preg_match('#^payment_intents/(\w+)$#', $path, $m)) {
            return $this->reply($this->intents[$m[1]]);
        }

        throw new \LogicException("Unexpected Stripe call: $method $path");
    }

    /** The member finished on Stripe's page. $intent is the payment intent's status. */
    public function finish(string $sessionId, string $intent, array $details = ['type' => 'card', 'card' => ['brand' => 'visa']]): void
    {
        $paid = $intent === 'succeeded';
        $this->sessions[$sessionId] = ['status' => 'complete', 'payment_status' => $paid ? 'paid' : 'unpaid', 'payment_intent' => "pi_$sessionId"] + $this->sessions[$sessionId];
        $this->intents["pi_$sessionId"] = ['id' => "pi_$sessionId", 'object' => 'payment_intent', 'status' => $intent,
            'latest_charge' => $paid ? ['id' => 'ch_1', 'object' => 'charge', 'payment_method_details' => $details] : null];
    }

    private function reply(array $body, int $code = 200): array
    {
        return [json_encode($body), $code, []];
    }
}
