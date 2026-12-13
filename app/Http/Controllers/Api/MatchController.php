<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use Illuminate\Support\Collection;
use App\Services\BookingService;
use App\Services\DuitNow\DuitNowService;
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
            ->map(fn (GameMatch $m) => $this->present($m, $userID));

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
     * POST /api/matches: reserves the court for the host, creates the match, and starts a
     * Stripe Checkout for the court. The match only appears in the lobby once the court is paid.
     */
    public function store(Request $request, BookingService $service): JsonResponse
    {
        $data = $request->validate(BookingController::slotRules() + [
            'facilityID' => 'required|integer', // existence is checked by BookingService::reserve
            'title' => 'required|string|min:3|max:60',
            'skillLevel' => 'required|in:Beginner,Intermediate,Advanced,All Levels',
            // No per-court player limit; 100 is only a sanity cap against typos
            'requiredPlayers' => 'required|integer|min:2|max:100',
            'description' => 'nullable|string|max:500',
            'paymentMethod' => 'nullable|in:card,duitnow', // card = Stripe (default), duitnow = DuitNow QR
        ]);
        $method = $data['paymentMethod'] ?? 'card';

        $user = $request->user();
        $userID = $user->userID;

        try {
            $result = Mongo::transaction(function () use ($user, $userID, $data, $service, $method) {
                $booked = $service->reserve($userID, [$data['facilityID']], $data['date'], $data['startHour'], $data['duration']);
                if (is_string($booked)) {
                    return $booked;
                }
                $booking = $booked['bookings']->first();

                $match = GameMatch::create([
                    'bookingID' => $booking->bookingID,
                    'hostUserID' => $userID,
                    'matchTitle' => trim($data['title']),
                    'skillLevel' => $data['skillLevel'],
                    'requiredPlayers' => $data['requiredPlayers'],
                    'currentPlayersCount' => 1,
                    'costPerPlayer' => round($booking->totalAmount / $data['requiredPlayers'], 2),
                    'description' => $data['description'] ?? null,
                    'matchStatus' => 'Open',
                ]);

                // The host pays for the whole court (non-refundable)
                MatchParticipant::create(['matchID' => $match->matchID, 'userID' => $userID, 'paymentStatus' => 'Paid']);

                if ($method === 'duitnow') {
                    // If the QR provider fails, the exception rolls back the reservation and the match
                    return ['match' => $match, 'payment' => app(DuitNowService::class)->createQr($user, 'Match', $booked['bookings'], $booked['txnID'], $booked['total'])];
                }

                // If Stripe fails, the exception rolls back the reservation and the match
                $payment = app(PaymentService::class)->createCheckout($user, 'Match', $booked['bookings'], $booked['txnID'], $booked['total'], $match->matchID);

                return ['match' => $match, 'payment' => $payment];
            });
        } catch (ApiErrorException $e) {
            Log::error('Stripe checkout failed', ['error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => __('The payment gateway is unavailable right now. Please try again.')], 502);
        } catch (\RuntimeException $e) {
            if ($method !== 'duitnow') {
                throw $e;
            }
            Log::error('DuitNow QR creation failed', ['error' => $e->getMessage()]);

            return response()->json(['success' => false, 'message' => __('DuitNow QR is unavailable right now. Please try again or pay by card.')], 502);
        }

        if (is_string($result)) {
            return response()->json(['success' => false, 'message' => $result], 422);
        }

        if ($method === 'duitnow') {
            return response()->json(['success' => true, 'gateway' => 'DuitNow', 'matchID' => $result['match']->matchID, 'payment' => DuitNowService::present($result['payment'])], 201);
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
            GameMatch::lockForWrite($id); // two players can't take the last slot at once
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

        return GameMatch::whereIn('bookingID', $paidBookings)->with(['booking.facility', 'host']);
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
            'facility' => $b->facility->facilityName,
            'location' => $b->facility->location,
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
            'courtTotal' => number_format((float) $b->totalAmount, 2, '.', ''),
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
