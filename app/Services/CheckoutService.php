<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\GameMatch;
use App\Models\MatchParticipant;
use App\Models\Payment;
use App\Models\User;
use App\Support\Mongo;

/**
 * "Reserve the court, then start the payment", used by the booking page, the match page and the
 * assistant, so all three share the same double-booking lock (BookingService::reserve).
 *
 * Both methods return an error message when the slot can't be taken. Gateway failures throw, which
 * rolls the reservation (and match) back.
 * $method is 'card' or 'fpx'; null lets the member choose on Stripe's page.
 */
class CheckoutService
{
    public function __construct(private BookingService $bookings) {}

    /** @param array{facilityIDs: array<int>, date: string, startHour: int, duration: int} $data */
    public function bookCourts(User $user, array $data, ?string $method = null): Payment|string
    {
        return Mongo::transaction(function () use ($user, $data, $method) {
            $reserved = $this->bookings->reserve($user->userID, $data['facilityIDs'], $data['date'], $data['startHour'], $data['duration']);
            if (is_string($reserved)) {
                return $reserved;
            }

            return app(PaymentService::class)->createCheckout($user, 'Booking', $reserved['bookings'], $reserved['txnID'], $reserved['total'], null, $method);
        });
    }

    /**
     * One match on one or more courts, all paid by the host together.
     * The match appears in the lobby only once the courts are paid.
     *
     * @param  array{facilityIDs: array<int>, date: string, startHour: int, duration: int, title: string, skillLevel: string, requiredPlayers: int, description?: ?string}  $data
     * @return array{match: GameMatch, payment: Payment}|string
     */
    public function hostMatch(User $user, array $data, ?string $method = null): array|string
    {
        return Mongo::transaction(function () use ($user, $data, $method) {
            $booked = $this->bookings->reserve($user->userID, $data['facilityIDs'], $data['date'], $data['startHour'], $data['duration']);
            if (is_string($booked)) {
                return $booked;
            }

            $match = GameMatch::create([
                'bookingID' => $booked['bookings']->first()->bookingID,
                'hostUserID' => $user->userID,
                'matchTitle' => trim($data['title']),
                'skillLevel' => $data['skillLevel'],
                'requiredPlayers' => $data['requiredPlayers'],
                'currentPlayersCount' => 1,
                'costPerPlayer' => round($booked['total'] / $data['requiredPlayers'], 2),
                'description' => $data['description'] ?? null,
                'matchStatus' => 'Open',
            ]);

            $booked['bookings']->each(fn (Booking $b) => $b->update(['matchID' => $match->matchID]));

            // The host pays for the courts in full (non-refundable)
            MatchParticipant::create(['matchID' => $match->matchID, 'userID' => $user->userID, 'paymentStatus' => 'Paid']);

            $payment = app(PaymentService::class)->createCheckout($user, 'Match', $booked['bookings'], $booked['txnID'], $booked['total'], $match->matchID, $method);

            return ['match' => $match, 'payment' => $payment];
        });
    }
}
