<?php

use App\Models\User;
use App\Services\PaymentService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

// Scheduler (run `php artisan schedule:work`, or cron `* * * * * php artisan schedule:run` on a server)
Schedule::command('finz:send-booking-reminders')->everyFiveMinutes()->withoutOverlapping(10);
Schedule::command('finz:send-match-alerts')->everyFiveMinutes()->withoutOverlapping(10);
Schedule::call(fn (PaymentService $payments) => $payments->syncPending())->name('finz:sync-payments')->everyFiveMinutes()->withoutOverlapping(10);

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// php artisan finz:set-role someone@example.com Admin
Artisan::command('finz:set-role {email} {role=Admin}', function (string $email, string $role) {
    if (! in_array($role, ['Admin', 'Pro', 'User'], true)) {
        return $this->error('Role must be Admin, Pro or User.');
    }

    $user = User::where('userEmail', $email)->first();
    if (! $user) {
        return $this->error("No user with email {$email}.");
    }

    $user->userRole = $role;
    $user->save();

    $this->info("{$user->userFullName} ({$user->username}) is now: {$role}");
})->purpose('Change a user\'s role (Admin = counter/staff access)');
