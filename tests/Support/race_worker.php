<?php

// Books court 1 in its own PHP process, to race another one: php race_worker.php <ai|page> <userID> <date> <startAt>
use App\Models\User;
use App\Services\CheckoutService;
use App\Services\FinzActions;
use App\Services\PaymentService;
use Illuminate\Contracts\Console\Kernel;
use Tests\Support\FakePaymentService;
use Tests\Support\LocalTestDatabase;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
LocalTestDatabase::assert();
$app->bind(PaymentService::class, fn () => new FakePaymentService(delayMs: 300));

[, $via, $userID, $date, $startAt] = $argv;
$user = User::find((int) $userID);
if (microtime(true) >= (float) $startAt) {
    exit('late: the workers did not overlap');
}
while (microtime(true) < (float) $startAt) {
    usleep(1000);
}

try {
    if ($via === 'ai') {
        app(FinzActions::class)->execute($user, 'book_court', ['facilityIDs' => [1], 'date' => $date, 'startHour' => 20, 'duration' => 1], 20.0);
        echo 'booked';
    } else {
        $result = app(CheckoutService::class)->bookCourts($user, ['facilityIDs' => [1], 'date' => $date, 'startHour' => 20, 'duration' => 1]);
        echo is_string($result) ? 'refused: '.$result : 'booked';
    }
} catch (\Throwable $e) {
    echo 'refused: '.$e->getMessage();
}
