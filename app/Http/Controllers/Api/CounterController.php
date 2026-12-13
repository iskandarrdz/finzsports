<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RewardRedemption;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Support\Mongo;

/**
 * Sport centre counter (Admin role): look up a member's voucher and hand over the reward.
 */
class CounterController extends Controller
{
    /** GET /api/counter/vouchers/{code} */
    public function show(string $code): JsonResponse
    {
        $voucher = $this->find($code);
        if (! $voucher) {
            return response()->json(['success' => false, 'message' => __('No voucher found with that code.')], 404);
        }

        return response()->json(['success' => true, 'voucher' => $this->present($voucher)]);
    }

    /** POST /api/counter/vouchers/{code}/claim: mark as collected (one time only). */
    public function claim(Request $request, string $code): JsonResponse
    {
        $result = Mongo::transaction(function () use ($request, $code) {
            $voucher = RewardRedemption::where('voucherCode', $this->normalise($code))->first();

            if (! $voucher) {
                return __('No voucher found with that code.');
            }

            // Two counters scanning the same voucher can't both hand it over
            RewardRedemption::lockForWrite($voucher->redemptionID);
            $voucher->refresh()->load(['reward', 'user']);

            return match ($voucher->displayStatus()) {
                'Claimed' => __('This voucher was already collected on :date.', ['date' => $voucher->claimedAt->translatedFormat('M d, Y H:i')]),
                'Expired' => __('This voucher expired on :date.', ['date' => $voucher->expiresAt->translatedFormat('M d, Y H:i')]),
                default => tap($voucher, fn ($v) => $v->update([
                    'status' => 'Claimed',
                    'claimedAt' => now(),
                    'claimedBy' => $request->user()->userID,
                ])),
            };
        });

        if (is_string($result)) {
            return response()->json(['success' => false, 'message' => $result], 422);
        }

        return response()->json([
            'success' => true,
            'message' => __('Voucher marked as collected. Please hand over: :reward.', ['reward' => $result->reward->rewardName]),
            'voucher' => $this->present($result),
        ]);
    }

    /** GET /api/counter/recent: vouchers collected today. */
    public function recent(): JsonResponse
    {
        $vouchers = RewardRedemption::with(['reward', 'user'])
            ->where('status', 'Claimed')
            ->where('claimedAt', '>=', now()->startOfDay())
            ->orderByDesc('claimedAt')
            ->limit(20)
            ->get()
            ->map(fn ($v) => $this->present($v));

        return response()->json(['success' => true, 'vouchers' => $vouchers]);
    }

    private function find(string $code): ?RewardRedemption
    {
        return RewardRedemption::with(['reward', 'user'])->where('voucherCode', $this->normalise($code))->first();
    }

    /** Accept "fzk7m3q9tp", "FZ K7M3 Q9TP", etc. */
    private function normalise(string $code): string
    {
        $raw = preg_replace('/[^A-Z0-9]/', '', strtoupper($code));
        if (str_starts_with($raw, 'FZ')) {
            $raw = substr($raw, 2);
        }

        return 'FZ-'.substr($raw, 0, 4).'-'.substr($raw, 4, 4);
    }

    private function present(RewardRedemption $v): array
    {
        return $v->toVoucher() + [
            'memberName' => $v->user?->userFullName,
            'memberUsername' => $v->user?->username,
        ];
    }
}
