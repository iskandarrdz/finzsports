<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Stripe\Exception\ApiErrorException;
use Stripe\Exception\SignatureVerificationException;
use Stripe\Webhook;

class PaymentController extends Controller
{
    /**
     * POST /api/payments/confirm  { sessionId }
     * Called by the success page after Stripe redirects back. Asks Stripe whether it was paid.
     */
    public function confirm(Request $request, PaymentService $payments): JsonResponse
    {
        $data = $request->validate(['sessionId' => 'required|string|max:255']);

        try {
            $payment = $payments->confirm($request->user(), $data['sessionId']);
        } catch (ApiErrorException $e) {
            Log::error('Stripe confirm failed', ['error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => __('Could not reach the payment gateway to confirm. Please refresh in a moment.')], 502);
        }

        if (! $payment) {
            return response()->json(['success' => false, 'message' => __('Payment not found.')], 404);
        }

        return response()->json(['success' => $payment->status === 'Paid', 'payment' => PaymentService::present($payment)]);
    }

    /**
     * POST /api/payments/cancel  { sessionId }
     * Member left Stripe without paying: closes the checkout and frees the reserved courts.
     */
    public function cancel(Request $request, PaymentService $payments): JsonResponse
    {
        $data = $request->validate(['sessionId' => 'required|string|max:255']);

        try {
            $payment = $payments->cancel($request->user(), $data['sessionId']);
        } catch (ApiErrorException $e) {
            Log::error('Stripe cancel failed', ['error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => __('Could not reach the payment gateway.')], 502);
        }

        if (! $payment) {
            return response()->json(['success' => false, 'message' => __('Payment not found.')], 404);
        }

        return response()->json(['success' => true, 'payment' => PaymentService::present($payment)]);
    }

    /**
     * POST /api/stripe/webhook  (public, verified by Stripe signature)
     * Backup to the return page: confirms payments even if the member closes the browser.
     * Set STRIPE_WEBHOOK_SECRET once the site is reachable by Stripe (or via `stripe listen`).
     */
    public function webhook(Request $request, PaymentService $payments): JsonResponse
    {
        $secret = config('services.stripe.webhook_secret');
        if (! $secret) {
            return response()->json(['message' => 'Webhook not configured.'], 503);
        }

        try {
            $event = Webhook::constructEvent($request->getContent(), (string) $request->header('Stripe-Signature'), $secret);
        } catch (SignatureVerificationException|\UnexpectedValueException $e) {
            return response()->json(['message' => 'Invalid signature.'], 400);
        }

        if (in_array($event->type, [
            'checkout.session.completed',
            'checkout.session.async_payment_succeeded',
            'checkout.session.async_payment_failed',
            'checkout.session.expired',
        ], true)) {
            $payments->syncFromStripe($event->data->object);
        }

        return response()->json(['received' => true]);
    }
}
