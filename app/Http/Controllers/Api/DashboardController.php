<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Payment;
use App\Models\RewardRedemption;
use App\Models\User;
use App\Services\BookingService;
use App\Services\MatchRecommender;
use App\Services\PaymentService;
use App\Support\MemberTier;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Member dashboard + notification feed, built entirely from the database
 * (bookings, payments, matches, reward redemptions).
 */
class DashboardController extends Controller
{
    public function __construct(private BookingService $bookings) {}

    /** GET /api/dashboard */
    public function index(Request $request): JsonResponse
    {
        PaymentService::releaseExpiredHolds();

        $user = $request->user()->fresh();
        $now = now();

        $all = Booking::with(['facility', 'match'])->where('userID', $user->userID)->get();
        $paid = $all->where('paymentStatus', 'Paid')->where('bookingStatus', '!=', 'Cancelled');

        $played = $paid->filter(fn (Booking $b) => BookingService::endsAt($b)->lessThanOrEqualTo($now));
        $upcoming = $paid
            ->filter(fn (Booking $b) => BookingService::endsAt($b)->greaterThan($now))
            ->sortBy(fn (Booking $b) => BookingService::startsAt($b)->timestamp)
            ->values();

        $hours = fn (Collection $c) => round($c->sum(fn (Booking $b) => BookingService::startsAt($b)->diffInMinutes(BookingService::endsAt($b)) / 60), 1);

        $myMatches = MatchController::fetch(
            MatchController::involving(MatchController::baseQuery(MatchController::recentDate())->where('matchStatus', '!=', 'Cancelled'), $user->userID),
            $user->userID,
        )
            ->filter(fn (GameMatch $m) => BookingService::endsAt($m->booking)->greaterThan($now))
            ->take(3)->values()
            ->map(fn (GameMatch $m) => MatchController::present($m, $user->userID));

        $openMatches = MatchController::fetch(MatchController::baseQuery(MatchController::recentDate())->where('matchStatus', '!=', 'Cancelled'), $user->userID)
            ->filter(fn (GameMatch $m) => $m->currentPlayersCount < $m->requiredPlayers
                && BookingService::startsAt($m->booking)->greaterThan($now))
            ->count();

        $matchesPlayed = MatchParticipant::where('userID', $user->userID)
            ->whereIn('matchID', GameMatch::where('matchStatus', '!=', 'Cancelled')->pluck('matchID')->all())
            ->count();

        // Last 6 months of court time
        $monthly = collect(range(5, 0))->map(function (int $ago) use ($played, $hours) {
            $month = now()->startOfMonth()->subMonths($ago);
            $inMonth = $played->filter(fn (Booking $b) => Carbon::parse($b->bookingDate)->isSameMonth($month));

            return ['month' => $month->translatedFormat('M'), 'hours' => $hours($inMonth), 'sessions' => $inMonth->count()];
        });

        $sportMix = $paid->groupBy(fn (Booking $b) => BookingService::sportOf($b->facility?->facilityType ?? ''))
            ->map(fn (Collection $c, string $sport) => ['sport' => $sport, 'hours' => $hours($c), 'sessions' => $c->count()])
            ->sortByDesc('hours')->values();

        return response()->json([
            'success' => true,
            'user' => [
                'name' => $user->userFullName,
                'username' => $user->username,
                'points' => (int) $user->rewardPoints,
                'memberSince' => Carbon::parse($user->dateAdded)->translatedFormat('M Y'),
                ...MemberTier::of($all),
            ],
            'stats' => [
                'upcomingBookings' => $upcoming->count(),
                'hoursPlayed' => $hours($played),
                'sessionsPlayed' => $played->count(),
                'totalSpent' => round((float) $paid->sum(fn (Booking $b) => (float) $b->totalAmount), 2),
                'matchesPlayed' => $matchesPlayed,
                'openMatches' => $openMatches,
                'activeVouchers' => RewardRedemption::where('userID', $user->userID)
                    ->where('status', '!=', 'Claimed')->where('expiresAt', '>', $now)->count(),
            ],
            'upcoming' => $upcoming->take(5)->map(fn (Booking $b) => $this->presentBooking($b))->values(),
            'myMatches' => $myMatches,
            'courts' => $this->courtsNow(),
            'monthly' => $monthly,
            'sportMix' => $sportMix,
            'activity' => $this->feed($user)->take(6)->values(),
        ]);
    }

    /** GET /api/notifications: events about the member's bookings, payments, matches and rewards. */
    public function notifications(Request $request): JsonResponse
    {
        return response()->json(['success' => true, 'notifications' => $this->feed($request->user())->take(50)->values()]);
    }

    // ------------------------------------------------------------------

    private function presentBooking(Booking $b): array
    {
        $start = BookingService::startsAt($b);

        return [
            'id' => $b->bookingID,
            'ref' => 'BKG-'.str_pad($b->bookingID, 4, '0', STR_PAD_LEFT),
            'facility' => $b->facility?->facilityName,
            'location' => $b->facility?->location,
            'sport' => BookingService::sportOf($b->facility?->facilityType ?? ''),
            'date' => Carbon::parse($b->bookingDate)->translatedFormat('D, M d'),
            'time' => BookingService::displayTime($b->startTime),
            'endTime' => BookingService::displayTime($b->endTime),
            'startsAt' => $start->toIso8601String(),
            'inProgress' => $start->lessThanOrEqualTo(now()),
            'matchID' => $b->match?->matchID,
            'matchTitle' => $b->match ? ($b->match->matchTitle ?: __(':sport Session', ['sport' => BookingService::sportOf($b->facility?->facilityType ?? '')])) : null,
        ];
    }

    /** Courts free for the current operating hour (or the 08:00 opening hour while closed). */
    private function courtsNow(): array
    {
        $now = now();
        $h = (int) $now->format('G');
        if ($h < BookingService::CLOSE_HOUR - 24) {           // 00:00-01:59 belongs to yesterday's session
            [$date, $hour, $label] = [$now->copy()->subDay()->toDateString(), $h + 24, __('Right now')];
        } elseif ($h < BookingService::OPEN_HOUR) {             // 02:00-07:59 closed
            [$date, $hour, $label] = [$now->toDateString(), BookingService::OPEN_HOUR, __('At opening')];
        } else {
            [$date, $hour, $label] = [$now->toDateString(), $h, __('Right now')];
        }

        $busy = $this->bookings->busyFacilityIds($date, $hour, 1);
        $facilities = Facility::all();

        $sports = collect(BookingService::SPORTS)->map(function (array $types, string $sport) use ($facilities, $busy) {
            $courts = $facilities->whereIn('facilityType', $types);
            $maintenance = $courts->where('status', 'Maintenance')->count();
            $inUse = $courts->where('status', '!=', 'Maintenance')->whereIn('facilityID', $busy)->count();

            return [
                'sport' => $sport,
                'total' => $courts->count(),
                'available' => $courts->count() - $maintenance - $inUse,
                'inUse' => $inUse,
                'maintenance' => $maintenance,
            ];
        })->values();

        return ['label' => $label, 'hour' => BookingService::displayTime(BookingService::timeString($hour)), 'sports' => $sports];
    }

    /** Newest-first event feed. Each item: id, type, title, message, at (ISO), link. */
    private function feed(User $user): Collection
    {
        $items = collect();
        $now = now();

        // Bookings, grouped per transaction (several courts can be paid together)
        Booking::with(['facility', 'match'])->where('userID', $user->userID)
            ->orderByDesc('dateAdded')->limit(150)->get()
            ->groupBy(fn (Booking $b) => $b->transactionID ?: 'b'.$b->bookingID)
            ->each(function (Collection $group, string $txn) use ($items, $now) {
                $first = $group->first();
                $courts = $group->map(fn ($b) => $b->facility?->facilityName)->filter()->join(', ', ' & ');
                $when = __(':date at :time', ['date' => Carbon::parse($first->bookingDate)->translatedFormat('M d'), 'time' => BookingService::displayTime($first->startTime)]);
                $match = $group->first(fn ($b) => $b->match !== null)?->match;
                $isMatch = $match !== null;
                $label = $isMatch ? '“'.($match->matchTitle ?: __(':sport Session', ['sport' => BookingService::sportOf($first->facility?->facilityType ?? '')])).'”: ' : '';
                $link = $isMatch ? '/user/matches/'.$match->matchID : '/user/my-bookings';
                $start = BookingService::startsAt($first);

                if ($first->paymentStatus === 'Paid' && $first->bookingStatus !== 'Cancelled') {
                    $items->push([
                        'id' => "bk-ok-$txn",
                        'type' => $isMatch ? 'match' : 'booking',
                        'title' => $isMatch ? __('Match court confirmed') : __('Booking confirmed'),
                        'message' => $label.__(':courts on :when is confirmed.', ['courts' => $courts, 'when' => $when]),
                        'at' => Carbon::parse($first->dateUpdated)->toIso8601String(),
                        'link' => $link,
                    ]);
                    if ($start->greaterThan($now) && $start->diffInHours($now, true) <= 24) {
                        $items->push([
                            'id' => "bk-soon-$txn",
                            'type' => 'reminder',
                            'title' => __('Game time soon'),
                            'message' => $label.__(':courts starts :time — :relative. See you on court!', ['courts' => $courts, 'time' => $start->format('H:i'), 'relative' => $start->diffForHumans()]),
                            'at' => $start->copy()->subDay()->toIso8601String(),
                            'link' => $link,
                        ]);
                    }
                } elseif ($first->bookingStatus === 'Cancelled') {
                    $items->push([
                        'id' => "bk-x-$txn",
                        'type' => 'booking',
                        'title' => $first->paymentStatus === 'Refunded' ? __('Booking refunded') : __('Reservation released'),
                        'message' => $first->paymentStatus === 'Refunded'
                            ? __(':courts on :when was cancelled and refunded.', ['courts' => $courts, 'when' => $when])
                            : __(':courts on :when was not paid in time, so the hold was released.', ['courts' => $courts, 'when' => $when]),
                        'at' => Carbon::parse($first->dateUpdated)->toIso8601String(),
                        'link' => '/user/my-bookings',
                    ]);
                }
            });

        // Payments -> points earned
        Payment::where('userID', $user->userID)->where('status', 'Paid')->orderByDesc('paidAt')->limit(50)->get()
            ->each(fn (Payment $p) => $items->push([
                'id' => "pay-{$p->paymentID}",
                'type' => 'payment',
                'title' => __('Payment received'),
                'message' => __('RM :amount paid for :what (:txn). You earned :points points.', ['amount' => number_format($p->amount, 2), 'what' => $p->purpose === 'Match' ? __('your match court') : __('your booking'), 'txn' => $p->transactionID, 'points' => (int) floor($p->amount)]),
                'at' => ($p->paidAt ?? Carbon::parse($p->dateUpdated))->toIso8601String(),
                'link' => '/user/rewards',
            ]));

        // New matches that fit my sports and levels, for members who asked to be told
        if (MatchRecommender::wantsAlerts($user)) {
            [$open, $paidAt] = MatchController::openWithPaidTimes();
            MatchRecommender::alertable($user, $open)
                ->filter(fn (GameMatch $m) => isset($paidAt[$m->matchID]) && (! $user->matchAlertsOnAt || $paidAt[$m->matchID]->gt($user->matchAlertsOnAt)))
                ->each(fn (GameMatch $m) => $items->push([
                    'id' => "mf-{$m->matchID}",
                    'type' => 'match',
                    'title' => __('New match for you'),
                    'message' => __('“:title” · :sport at :court on :date at :time.', ['title' => $m->displayTitle(), 'sport' => __(BookingService::sportOf($m->booking->facility?->facilityType ?? '')), 'court' => $m->courtNames(), 'date' => Carbon::parse($m->booking->bookingDate)->translatedFormat('M d'), 'time' => BookingService::displayTime($m->booking->startTime)]),
                    'at' => $paidAt[$m->matchID]->toIso8601String(),
                    'link' => '/user/matches/'.$m->matchID,
                ]));
        }

        // Matches I joined (not hosted)
        MatchParticipant::with(['match.booking.facility', 'match.courts.facility'])->where('userID', $user->userID)->orderByDesc('joinDate')->limit(50)->get()
            ->filter(fn ($p) => $p->match && $p->match->hostUserID !== $user->userID && $p->match->booking)
            ->each(function ($p) use ($items, $now) {
                $start = BookingService::startsAt($p->match->booking);
                if ($p->match->matchStatus !== 'Cancelled' && $start->greaterThan($now) && $start->diffInHours($now, true) <= 24) {
                    $items->push([
                        'id' => "mj-soon-{$p->participantID}",
                        'type' => 'reminder',
                        'title' => __('Game time soon'),
                        'message' => '“'.$p->match->displayTitle().'”: '.__(':courts starts :time — :relative. See you on court!', ['courts' => $p->match->courtNames(), 'time' => $start->format('H:i'), 'relative' => $start->diffForHumans()]),
                        'at' => $start->copy()->subDay()->max($p->joinDate)->toIso8601String(),
                        'link' => '/user/matches/'.$p->matchID,
                    ]);
                }
            })
            ->each(fn ($p) => $items->push([
                'id' => "mj-{$p->participantID}",
                'type' => 'match',
                'title' => $p->match->matchStatus === 'Cancelled' ? __('Match cancelled') : __('You joined a match'),
                'message' => __('“:title” · :sport at :court on :date at :time.', ['title' => $p->match->displayTitle(), 'sport' => BookingService::sportOf($p->match->booking->facility->facilityType), 'court' => $p->match->courtNames(), 'date' => Carbon::parse($p->match->booking->bookingDate)->translatedFormat('M d'), 'time' => BookingService::displayTime($p->match->booking->startTime)]),
                'at' => Carbon::parse($p->joinDate)->toIso8601String(),
                'link' => '/user/matches/'.$p->matchID,
            ]));

        // Players joining matches I host
        MatchParticipant::with(['user', 'match.booking.facility'])
            ->whereIn('matchID', GameMatch::where('hostUserID', $user->userID)->pluck('matchID')->all())
            ->where('userID', '!=', $user->userID)
            ->orderByDesc('joinDate')->limit(50)->get()
            ->each(fn ($p) => $items->push([
                'id' => "mh-{$p->participantID}",
                'type' => 'match',
                'title' => __('New player in your match'),
                'message' => __(':name joined “:title” (:count/:total players).', ['name' => $p->user?->userFullName ?? __('A player'), 'title' => $p->match->displayTitle(), 'count' => $p->match->currentPlayersCount, 'total' => $p->match->requiredPlayers]),
                'at' => Carbon::parse($p->joinDate)->toIso8601String(),
                'link' => '/user/matches/'.$p->matchID,
            ]));

        // Rewards claimed / collected
        RewardRedemption::with('reward')->where('userID', $user->userID)->orderByDesc('dateAdded')->limit(50)->get()
            ->each(function (RewardRedemption $r) use ($items) {
                $items->push([
                    'id' => "rw-{$r->redemptionID}",
                    'type' => 'rewards',
                    'title' => __('Reward claimed'),
                    'message' => __(':reward for :points points. Voucher :code.', ['reward' => $r->reward?->rewardName, 'points' => $r->pointsSpent, 'code' => $r->voucherCode]),
                    'at' => Carbon::parse($r->dateAdded)->toIso8601String(),
                    'link' => '/user/rewards',
                ]);
                if ($r->claimedAt) {
                    $items->push([
                        'id' => "rwc-{$r->redemptionID}",
                        'type' => 'rewards',
                        'title' => __('Reward collected'),
                        'message' => __('You collected :reward at the counter.', ['reward' => $r->reward?->rewardName]),
                        'at' => Carbon::parse($r->claimedAt)->toIso8601String(),
                        'link' => '/user/rewards',
                    ]);
                }
            });

        return $items->sortByDesc('at')->values();
    }
}
