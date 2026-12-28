<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Support\MemberTier;
use App\Support\Mongo;

class RewardController extends Controller
{
    private const CATEGORY_ORDER = ['Food & Beverage', 'Equipment', 'Merchandise', 'Court'];

    /**
     * GET /api/rewards
     * Points balance, the reward catalog and the points history (earned + spent).
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $catalog = Reward::where('isActive', true)
            ->get()
            ->sortBy(fn (Reward $r) => [array_search($r->category, self::CATEGORY_ORDER, true), $r->pointsCost])
            ->values()
            ->map(fn (Reward $r) => [
                'id' => $r->rewardID,
                'name' => $r->rewardName,
                'description' => $r->description,
                'category' => $r->category,
                'points' => $r->pointsCost,
                'validDays' => $r->validDays,
                'outOfStock' => $r->stock !== null && $r->stock <= 0,
            ]);

        // Points earned: one entry per payment (a multi-court booking shares a transaction ID)
        $earned = Booking::with('facility')
            ->where('userID', $user->userID)
            ->where('paymentStatus', 'Paid')
            ->get()
            ->groupBy(fn ($b) => $b->transactionID ?: 'B'.$b->bookingID)
            ->map(fn ($group) => [
                'title' => __('Booking: ').$group->pluck('facility.facilityName')->filter()->unique()->implode(', '),
                'at' => $group->min('dateAdded'),
                'points' => (int) floor($group->sum('totalAmount')),
            ]);

        $spent = RewardRedemption::with('reward')
            ->where('userID', $user->userID)
            ->get()
            ->map(fn (RewardRedemption $r) => [
                'title' => __('Claimed: ').$r->reward->rewardName,
                'at' => $r->dateAdded,
                'points' => -$r->pointsSpent,
            ]);

        $history = $earned->values()->concat($spent)
            ->sortByDesc(fn ($h) => Carbon::parse($h['at'])->timestamp)
            ->take(20)
            ->values()
            ->map(fn ($h) => [
                'title' => $h['title'],
                'date' => Carbon::parse($h['at'])->translatedFormat('M d, Y'),
                'points' => $h['points'],
            ]);

        return response()->json([
            'success' => true,
            'currentPoints' => (int) $user->rewardPoints,
            'lifetimePoints' => (int) $earned->sum('points'),
            'tier' => MemberTier::of(Booking::where('userID', $user->userID)->get())['tier'], // same as Dashboard and Profile
            'activeVouchers' => RewardRedemption::where('userID', $user->userID)
                ->where('status', 'Active')->where('expiresAt', '>', now())->count(),
            'catalog' => $catalog,
            'history' => $history,
        ]);
    }

    /** GET /api/rewards/vouchers: my vouchers, usable ones first. */
    public function vouchers(Request $request): JsonResponse
    {
        $vouchers = RewardRedemption::with('reward')
            ->where('userID', $request->user()->userID)
            ->orderByDesc('dateAdded')
            ->get()
            ->map(fn (RewardRedemption $r) => $r->toVoucher())
            ->sortBy(fn ($v) => ['Active' => 0, 'Claimed' => 1, 'Expired' => 2][$v['status']])
            ->values();

        return response()->json(['success' => true, 'vouchers' => $vouchers]);
    }

    /**
     * POST /api/rewards/{id}/claim
     * Spends points on a reward and issues a voucher to show at the counter.
     */
    public function claim(Request $request, int $id): JsonResponse
    {
        $userID = $request->user()->userID;

        $result = Mongo::transaction(function () use ($userID, $id) {
            Reward::lockForWrite($id); 
            $reward = Reward::where('isActive', true)->find($id);
            if (! $reward) {
                return __('This reward is no longer available.');
            }
            if ($reward->stock !== null && $reward->stock <= 0) {
                return __('Sorry, this reward is out of stock.');
            }

            User::lockForWrite($userID);
            $user = User::whereKey($userID)->first();
            if ((int) $user->rewardPoints < $reward->pointsCost) {
                return __('You do not have enough points for this reward.');
            }
            $user->rewardPoints = (int) $user->rewardPoints - $reward->pointsCost;
            $user->save();
            if ($reward->stock !== null) {
                $reward->decrement('stock');
            }
            return RewardRedemption::create([
                'userID' => $userID,
                'rewardID' => $reward->rewardID,
                'pointsSpent' => $reward->pointsCost,
                'voucherCode' => $this->newVoucherCode(),
                'status' => 'Active',
                'expiresAt' => now()->addDays($reward->validDays)->endOfDay(),
            ])->load('reward');
        });

        if (is_string($result)) {
            return response()->json(['success' => false, 'message' => $result], 422);
        }

        return response()->json([
            'success' => true,
            'message' => __('Reward claimed! Show your voucher at the counter to collect it.'),
            'voucher' => $result->toVoucher(),
            'currentPoints' => (int) User::whereKey($userID)->value('rewardPoints'),
        ], 201);
    }

    /** Unique code like FZ-K7M3-Q9TP (no 0/O/1/I to avoid misreading at the counter). */
    private function newVoucherCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        do {
            $chars = '';
            for ($i = 0; $i < 8; $i++) {
                $chars .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
            $code = 'FZ-'.substr($chars, 0, 4).'-'.substr($chars, 4);
        } while (RewardRedemption::where('voucherCode', $code)->exists());

        return $code;
    }
}
