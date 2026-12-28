<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Payment;
use Illuminate\Support\Collection;
use App\Services\BookingService;
use App\Services\CheckoutService;
use App\Services\MatchRecommender;
use App\Services\PaymentService;
use Illuminate\Support\Facades\Log;
use Stripe\Exception\ApiErrorException;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Support\Mongo;

class MatchController extends Controller
{
    /**
     * GET /api/matches?scope=open   upcoming matches anyone can join (default)
     * GET /api/matches?scope=mine   upcoming matches I host or have joined
     */
    public function index(Request $request): JsonResponse
    {
        $userID = $request->user()->userID;
        $mine = $request->query('scope') === 'mine';

        $query = self::baseQuery(self::recentDate())->where('matchStatus', '!=', 'Cancelled');
        if ($mine) {
            self::involving($query, $userID);
        }

        $matches = self::fetch($query, $userID)
            // mine: still running or upcoming. open: not started yet, so people can still join (full ones show as Full)
            ->filter(fn (GameMatch $m) => ($mine ? BookingService::endsAt($m->booking) : BookingService::startsAt($m->booking))->greaterThan(now()))
            ->values()
            ->map(function (GameMatch $m) use ($request, $userID) {
                $match = self::present($m, $userID);

                // Someone else's match in my sport and at my level: marked on its lobby card
                return $match + ['fitsYou' => ! $match['isHost'] && MatchRecommender::fits($request->user(), $match['sport'], $match['level'])];
            });

        return response()->json(['success' => true, 'matches' => $matches]);
    }

    /** GET /api/matches/{id}: full details incl. player list. */
    public function show(Request $request, int $id): JsonResponse
    {
        $userID = $request->user()->userID;
        $match = self::fetch(self::baseQuery()->with('participants.user')->where('matchID', $id), $userID)->first();

        if (! $match) {
            return response()->json(['success' => false, 'message' => __('Match not found.')], 404);
        }

        $players = $match->participants
            ->sortBy(fn ($p) => [$p->userID !== $match->hostUserID, $p->joinDate])
            ->values()
            ->map(fn (MatchParticipant $p) => [
                'name' => $p->user?->userFullName ?? __('Unknown player'),
                'isHost' => $p->userID === $match->hostUserID,
                'isYou' => $p->userID === $userID,
            ]);

        return response()->json([
            'success' => true,
            'match' => $this->present($match, $userID) + ['players' => $players],
        ]);
    }

    /**
     * POST /api/matches: reserves the host's courts (one or more), creates the match, and starts one
     * Stripe Checkout for all of them. The match only appears in the lobby once that is paid.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(BookingController::slotRules() + [
            'facilityIDs' => 'required_without:facilityID|array|min:1|max:20', // existence is checked by BookingService::reserve
            'facilityIDs.*' => 'integer|distinct',
            'facilityID' => 'integer', // one court, as sent by pages opened before several courts were possible
            'title' => 'required|string|min:3|max:60',
            'skillLevel' => 'required|in:Beginner,Intermediate,Advanced,All Levels',
            // No per-court player limit; 100 is only a sanity cap against typos
            'requiredPlayers' => 'required|integer|min:2|max:100',
            'description' => 'nullable|string|max:500',
            'paymentMethod' => 'nullable|in:card,fpx', // fpx = online banking; both are paid on Stripe's page
        ]);
        $data['facilityIDs'] ??= [$data['facilityID']];
        $method = $data['paymentMethod'] ?? 'card';

        $user = $request->user();

        try {
            $result = app(CheckoutService::class)->hostMatch($user, $data, $method);
        } catch (ApiErrorException $e) {
            return response()->json(['success' => false, 'message' => PaymentService::startFailedMessage($method, $e)], 502);
        }

        if (is_string($result)) {
            return response()->json(['success' => false, 'message' => $result], 422);
        }

        return response()->json([
            'success' => true,
            'matchID' => $result['match']->matchID,
            'checkoutUrl' => $result['payment']->checkoutUrl,
            'txnID' => $result['payment']->transactionID,
            'total' => $result['payment']->amount,
        ], 201);
    }

    /** POST /api/matches/{id}/join: take an open slot. */
    public function join(Request $request, int $id): JsonResponse
    {
        $userID = $request->user()->userID;

        return $this->respond(Mongo::transaction(function () use ($id, $userID) {
            GameMatch::lockForWrite($id); 
            $match = GameMatch::with('booking')->find($id);

            if (! $match || ! $match->booking || $match->booking->paymentStatus !== 'Paid') {
                return [false, 'Match not found.'];
            }
            if ($match->hostUserID === $userID) {
                return [false, 'You are the host of this match.'];
            }
            if ($match->matchStatus === 'Cancelled') {
                return [false, 'This match has been cancelled.'];
            }
            if (BookingService::startsAt($match->booking)->lessThanOrEqualTo(now())) {
                return [false, 'This match has already started.'];
            }
            if (MatchParticipant::where('matchID', $id)->where('userID', $userID)->exists()) {
                return [false, 'You have already joined this match.'];
            }
            if ($match->currentPlayersCount >= $match->requiredPlayers) {
                return [false, 'This match is already full.'];
            }

            MatchParticipant::create(['matchID' => $id, 'userID' => $userID, 'paymentStatus' => 'Pending']);

            $match->currentPlayersCount += 1;
            $match->matchStatus = $match->currentPlayersCount >= $match->requiredPlayers ? 'Full' : 'Open';
            $match->save();

            return [true, 'You have joined the match.'];
        }));
    }

    /** POST /api/matches/{id}/leave: give up a slot before the match starts. */
    public function leave(Request $request, int $id): JsonResponse
    {
        $userID = $request->user()->userID;

        return $this->respond(Mongo::transaction(function () use ($id, $userID) {
            GameMatch::lockForWrite($id);
            $match = GameMatch::with('booking')->find($id);

            if (! $match || ! $match->booking) {
                return [false, 'Match not found.'];
            }
            if ($match->hostUserID === $userID) {
                return [false, 'The host cannot leave. Cancel the match instead.'];
            }
            if (BookingService::startsAt($match->booking)->lessThanOrEqualTo(now())) {
                return [false, 'This match has already started.'];
            }

            $deleted = MatchParticipant::where('matchID', $id)->where('userID', $userID)->delete();
            if (! $deleted) {
                return [false, 'You are not in this match.'];
            }

            $match->currentPlayersCount = max(1, $match->currentPlayersCount - 1);
            if ($match->matchStatus === 'Full') {
                $match->matchStatus = 'Open';
            }
            $match->save();

            return [true, 'You have left the match.'];
        }));
    }

    /**
     * POST /api/matches/{id}/cancel: host only, before it starts.
     * Only closes the match. The court booking is non-refundable: it stays paid and confirmed
     * under the host (who keeps the court and the reward points).
     */
    public function cancel(Request $request, int $id): JsonResponse
    {
        $userID = $request->user()->userID;

        return $this->respond(Mongo::transaction(function () use ($id, $userID) {
            GameMatch::lockForWrite($id);
            $match = GameMatch::with('booking')->find($id);

            if (! $match || ! $match->booking) {
                return [false, 'Match not found.'];
            }
            if ($match->hostUserID !== $userID) {
                return [false, 'Only the host can cancel this match.'];
            }
            if ($match->matchStatus === 'Cancelled') {
                return [false, 'This match is already cancelled.'];
            }
            if (BookingService::startsAt($match->booking)->lessThanOrEqualTo(now())) {
                return [false, 'This match has already started.'];
            }

            $match->update(['matchStatus' => 'Cancelled']);

            return [true, 'Match cancelled. Your court booking is non-refundable and remains booked under your name.'];
        }));
    }

    /**
     * Matches whose court is paid (a match exists for others only once its court is paid), with
     * booking/facility/host loaded. $fromDate skips matches on older operating dates.
     */
    public static function baseQuery(?string $fromDate = null): Builder
    {
        $paidBookings = Booking::where('paymentStatus', 'Paid')
            ->when($fromDate, fn ($q) => $q->where('bookingDate', '>=', $fromDate))
            ->pluck('bookingID')->all();

        return GameMatch::whereIn('bookingID', $paidBookings)->with(['booking.facility', 'courts.facility', 'host']);
    }

    /**
     * Matches people can still join, soonest first, and when each was paid for (when it opened).
     *
     * @return array{0: Collection<int, GameMatch>, 1: Collection<int, Carbon>} the second is keyed by matchID
     */
    public static function openWithPaidTimes(): array
    {
        $matches = self::baseQuery(self::recentDate())->with('participants')->where('matchStatus', '!=', 'Cancelled')->get()
            ->filter(fn (GameMatch $m) => $m->isJoinable())
            ->sortBy(fn (GameMatch $m) => BookingService::startsAt($m->booking)->timestamp)->values();
        $payments = Payment::whereIn('transactionID', $matches->pluck('booking.transactionID')->filter()->values()->all())
            ->where('status', 'Paid')->get()->keyBy('transactionID');

        return [$matches, $matches->mapWithKeys(fn (GameMatch $m) => [$m->matchID => $payments->get($m->booking->transactionID)?->paidAt])->filter()];
    }

    /** Limits a match query to ones the user hosts or has joined. */
    public static function involving(Builder $query, int $userID): Builder
    {
        $joined = MatchParticipant::where('userID', $userID)->pluck('matchID')->all();

        return $query->where(fn (Builder $q) => $q->where('hostUserID', $userID)->orWhereIn('matchID', $joined));
    }

    /** Runs a match query: flags the ones the user is in (is_joined) and orders them by court time. */
    public static function fetch(Builder $query, int $userID): Collection
    {
        $matches = $query->get()->filter(fn (GameMatch $m) => $m->booking !== null);
        $joined = MatchParticipant::where('userID', $userID)
            ->whereIn('matchID', $matches->pluck('matchID')->all())
            ->pluck('matchID')->map(fn ($id) => (int) $id)->all();

        return $matches
            ->each(fn (GameMatch $m) => $m->setAttribute('is_joined', in_array($m->matchID, $joined, true)))
            ->sortBy(fn (GameMatch $m) => [$m->booking->bookingDate, $m->booking->startTime])
            ->values();
    }

    /**
     * Earliest operating date that can still have a running/upcoming match (sessions run past
     * midnight, so yesterday's can still be on). Exact start/end checks happen in PHP.
     */
    public static function recentDate(): string
    {
        return now()->subDay()->toDateString();
    }

    /** API shape of a match for the lobby/details pages. */
    public static function present(GameMatch $m, int $userID): array
    {
        $b = $m->booking;
        $courts = $m->playableCourts();
        $start = BookingService::startsAt($b);
        $end = BookingService::endsAt($b);

        $status = match (true) {
            $m->matchStatus === 'Cancelled' => 'Cancelled',
            $end->lessThanOrEqualTo(now()) => 'Completed',
            $start->lessThanOrEqualTo(now()) => 'In Progress',
            $m->currentPlayersCount >= $m->requiredPlayers => 'Full',
            default => 'Open',
        };

        return [
            'id' => $m->matchID,
            'title' => $m->displayTitle(),
            'sport' => BookingService::sportOf($b->facility->facilityType),
            'facility' => $m->courtNames(),
            'courtCount' => $courts->count(),
            'location' => $courts->map(fn (Booking $c) => $c->facility?->location)->filter()->unique()->implode(', ') ?: null,
            'host' => $m->host?->userFullName,
            'level' => $m->skillLevel,
            'description' => $m->description,
            'date' => Carbon::parse($b->bookingDate)->translatedFormat('M d, Y'), // operating date
            'dateISO' => (string) $b->bookingDate,
            'time' => BookingService::displayTime($b->startTime),
            'endTime' => BookingService::displayTime($b->endTime),
            'duration' => (int) round($start->diffInMinutes($end) / 60),
            'joined' => (int) $m->currentPlayersCount,
            'total' => (int) $m->requiredPlayers,
            'slots' => max(0, (int) $m->requiredPlayers - (int) $m->currentPlayersCount),
            'courtTotal' => number_format((float) $courts->sum('totalAmount'), 2, '.', ''),
            'status' => $status,
            'isHost' => $m->hostUserID === $userID,
            'isJoined' => (bool) $m->is_joined,
        ];
    }

    /** @param array{0: bool, 1: string} $result */
    private function respond(array $result): JsonResponse
    {
        [$ok, $message] = $result;

        return response()->json(['success' => $ok, 'message' => __($message)], $ok ? 200 : 422);
    }
}
