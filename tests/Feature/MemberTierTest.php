<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Facility;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class MemberTierTest extends TestCase
{
    public function test_rewards_shows_the_same_tier_as_the_dashboard(): void
    {
        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]);
        Facility::create(['facilityName' => 'Badminton Court 1', 'facilityType' => 'Badminton']);
        $user = User::create(['username' => 'aina', 'userFullName' => 'Aina', 'userEmail' => 'aina@example.test', 'password' => 'secret123']);
        $this->actingAs($user, 'sanctum');

        $spend = fn (int $amount, string $status = 'Confirmed') => Booking::create([
            'userID' => $user->userID, 'facilityID' => 1, 'bookingDate' => now()->subDays(3)->toDateString(),
            'startTime' => '10:00:00', 'endTime' => '11:00:00', 'totalAmount' => $amount,
            'paymentStatus' => 'Paid', 'bookingStatus' => $status,
        ]);
        $expect = function (string $tier) {
            $this->getJson('/api/dashboard')->assertOk()->assertJsonPath('user.tier', $tier);
            $this->getJson('/api/rewards')->assertOk()->assertJsonPath('tier', $tier);
        };

        $expect('Rookie');
        $spend(299);
        $spend(500, 'Cancelled'); // cancelled bookings don't count
        $expect('Rookie');
        $spend(1);
        $expect('Pro');
        $spend(700);
        $expect('Elite');
        $spend(2000);
        $expect('Legend');
    }
}
