<?php

namespace Tests\Support;

use App\Models\Payment;
use App\Models\User;
use App\Services\PaymentService;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/** Records the payment like the real one, without calling Stripe. */
class FakePaymentService extends PaymentService
{
    public function __construct(private bool $fails = false, private int $delayMs = 0) {}

    public function createCheckout(User $user, string $purpose, Collection $bookings, string $txnID, float $total, ?int $matchID = null, ?string $method = null): Payment
    {
        if ($this->fails) {
            throw new \Stripe\Exception\ApiConnectionException('Stripe is down');
        }
        usleep($this->delayMs * 1000);

        return Payment::create([
            'userID' => $user->userID,
            'transactionID' => $txnID,
            'purpose' => $purpose,
            'amount' => $total,
            'paymentMethod' => $method,
            'stripeSessionId' => 'cs_test_'.Str::random(20),
            'status' => 'Pending',
            'expiresAt' => now()->addMinutes(31),
        ])->setAttribute('checkoutUrl', 'https://checkout.test/'.$txnID);
    }
}
