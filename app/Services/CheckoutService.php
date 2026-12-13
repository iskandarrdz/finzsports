<?php

namespace App\Services;

use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Payment;
use App\Models\User;
use App\Services\DuitNow\DuitNowService;
use App\Support\Mongo;

/**
 * "Reserve the court, then start the payment", used by the booking page, the match page and the
 * assistant, so all three share the same double-booking lock (BookingService::reserve).
 *
 * Both methods return an error message when the slot can't be taken. Gateway failures throw, which
 * rolls the reservation (and match) back.
 */
class CheckoutService
{
    public function __construct(private BookingService $bookings) {}

    /** @param array{facilityIDs: array<int>, date: string, startHour: int, duration: int} $data */
    public function bookCourts(User $user, array $data, string $method = 'card'): Payment|string
    {
        return Mongo::transaction(function () use ($user, $data, $method) {
            $reserved = $this->bookings->reserve($user->userID, $data['facilityIDs'], $data['date'], $data['startHour'], $data['duration']);
            if (is_string($reserved)) {
                return $reserved;
            }

            if ($method === 'duitnow') {
                return app(DuitNowService::class)->createQr($user, 'Booking', $reserved['bookings'], $reserved['txnID'], $reserved['total']);
            }

            return app(PaymentService::class)->createCheckout($user, 'Booking', $reserved['bookings'], $reserved['txnID'], $reserved['total']);
        });
    }

    /**
     * The match appears in the lobby only once the court is paid.
     *
     * @param  array{facilityID: int, date: string, startHour: int, duration: int, title: string, skillLevel: string, requiredPlayers: int, description?: ?string}  $data
     * @return array{match: GameMatch, payment: Payment}|string
     */
    public function hostMatch(User $user, array $data, string $method = 'card'): array|string
    {
        return Mongo::transaction(function () use ($user, $data, $method) {
            $booked = $this->bookings->reserve($user->userID, [$data['facilityID']], $data['date'], $data['startHour'], $data['duration']);
            if (is_string($booked)) {
                return $booked;
            }
            $booking = $booked['bookings']->first();

            $match = GameMatch::create([
                'bookingID' => $booking->bookingID,
                'hostUserID' => $user->userID,
                'matchTitle' => trim($data['title']),
                'skillLevel' => $data['skillLevel'],
                'requiredPlayers' => $data['requiredPlayers'],
                'currentPlayersCount' => 1,
                'costPerPlayer' => round($booking->totalAmount / $data['requiredPlayers'], 2),
                'description' => $data['description'] ?? null,
                'matchStatus' => 'Open',
            ]);

            // The host pays for the whole court (non-refundable)
            MatchParticipant::create(['matchID' => $match->matchID, 'userID' => $user->userID, 'paymentStatus' => 'Paid']);

            if ($method === 'duitnow') {
                $payment = app(DuitNowService::class)->createQr($user, 'Match', $booked['bookings'], $booked['txnID'], $booked['total']);
            } else {
                $payment = app(PaymentService::class)->createCheckout($user, 'Match', $booked['bookings'], $booked['txnID'], $booked['total'], $match->matchID);
            }

            return ['match' => $match, 'payment' => $payment];
        });
    }
}
