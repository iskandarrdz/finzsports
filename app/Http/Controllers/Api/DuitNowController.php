<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DuitNow\DuitNowService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** DuitNow QR endpoints. Stripe has its own controller (PaymentController) and is not touched here. */
class DuitNowController extends Controller
{
    /** GET /api/payments/duitnow/{txnID}: QR + live status, polled by the checkout page. */
    public function show(Request $request, DuitNowService $duitnow, string $txnID): JsonResponse
    {
        $payment = $duitnow->find($request->user(), $txnID);
        if (! $payment) {
            return response()->json(['success' => false, 'message' => __('Payment not found.')], 404);
        }

        return response()->json(['success' => true, 'payment' => DuitNowService::present($payment)]);
    }

    /** POST /api/payments/duitnow/{txnID}/cancel: member gives up; frees the courts. */
    public function cancel(Request $request, DuitNowService $duitnow, string $txnID): JsonResponse
    {
        $payment = $duitnow->cancel($request->user(), $txnID);
        if (! $payment) {
            return response()->json(['success' => false, 'message' => __('Payment not found.')], 404);
        }

        return response()->json(['success' => true, 'payment' => DuitNowService::present($payment)]);
    }

    /** POST /api/payments/duitnow/{txnID}/simulate: SIMULATION MODE ONLY, pretends the bank paid. */
    public function simulate(Request $request, DuitNowService $duitnow, string $txnID): JsonResponse
    {
        [$status, $message] = $duitnow->simulatePayment($request->user(), $txnID);

        return response()->json(['success' => $status === 200, 'message' => __($message)], $status);
    }

    /** POST /api/duitnow/webhook: public, server-to-server, authenticity checked by the gateway driver. */
    public function webhook(Request $request): JsonResponse
    {
        try {
            $duitnow = app(DuitNowService::class);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => 'DuitNow is not configured.'], 503);
        }

        [$status, $message] = $duitnow->handleWebhook($request);

        return response()->json(['received' => $status < 300, 'message' => $message], $status);
    }
}
