<?php

use App\Http\Controllers\Api\AdminBookingController;
use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AdminFacilityController;
use App\Http\Controllers\Api\AdminPricingController;
use App\Http\Controllers\Api\AdminReportController;
use App\Http\Controllers\Api\AssistantController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\CounterController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\FacilityController;
use App\Http\Controllers\Api\MatchController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ReceiptController;
use App\Http\Controllers\Api\RewardController;
use App\Http\Controllers\EmailVerificationController;
use App\Http\Controllers\GoogleAuthController;
use Illuminate\Support\Facades\Route;

// All routes here are prefixed with /api

// Public
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/forgot-password', [PasswordResetController::class, 'send'])->middleware('throttle:6,1,forgot-password');
Route::post('/reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:10,1,reset-password');
Route::post('/auth/google/exchange', [GoogleAuthController::class, 'exchange'])->middleware('throttle:10,1,google-exchange'); // one-time code -> token
Route::get('/facilities', [FacilityController::class, 'index']);
Route::get('/price', [FacilityController::class, 'price']);
Route::get('/availability', [BookingController::class, 'availability']);

// Stripe calls this directly (verified by signature, not by login)
Route::post('/stripe/webhook', [PaymentController::class, 'webhook']);

// Logged in (Authorization: Bearer <token>)
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::put('/profile', [ProfileController::class, 'update']);
    Route::put('/profile/match-preferences', [ProfileController::class, 'matchPreferences']); // favourite sports with a level each
    Route::put('/profile/locale', [ProfileController::class, 'locale']); // EN / BM switch: language for emails + receipts

    // Email verification: resend (60 s cooldown per member + at most 6 an hour)
    Route::post('/email/verification-notification', [EmailVerificationController::class, 'resend'])->middleware('throttle:6,60,verify-resend');

    Route::get('/dashboard', [DashboardController::class, 'index']);
    Route::get('/notifications', [DashboardController::class, 'notifications']);

    Route::get('/bookings', [BookingController::class, 'index']);
    Route::post('/bookings', [BookingController::class, 'store'])->middleware('verified.email'); // -> Stripe checkoutUrl (card / FPX)
    Route::get('/receipts', [ReceiptController::class, 'index']);            // all paid bookings (PDF)
    Route::get('/receipts/{txnID}', [ReceiptController::class, 'show']);    // one receipt (PDF)

    Route::post('/payments/confirm', [PaymentController::class, 'confirm']);
    Route::post('/payments/cancel', [PaymentController::class, 'cancel']);

    Route::get('/matches', [MatchController::class, 'index']);            // ?scope=open|mine
    Route::post('/matches', [MatchController::class, 'store'])->middleware('verified.email'); // books + pays for the court
    Route::get('/matches/{id}', [MatchController::class, 'show'])->whereNumber('id');
    Route::post('/matches/{id}/join', [MatchController::class, 'join'])->whereNumber('id');
    Route::post('/matches/{id}/leave', [MatchController::class, 'leave'])->whereNumber('id');
    Route::post('/matches/{id}/cancel', [MatchController::class, 'cancel'])->whereNumber('id');

    // AI assistant: chat only reads and proposes; confirm saves (same rules as POST /bookings)
    Route::post('/assistant/chat', [AssistantController::class, 'chat'])->middleware('throttle:20,1,assistant');
    Route::post('/assistant/confirm', [AssistantController::class, 'confirm'])->middleware(['verified.email', 'throttle:10,1,assistant-confirm']);
    Route::post('/assistant/cancel', [AssistantController::class, 'cancel'])->middleware('throttle:20,1,assistant-cancel');

    Route::get('/rewards', [RewardController::class, 'index']);
    Route::get('/rewards/vouchers', [RewardController::class, 'vouchers']);
    Route::post('/rewards/{id}/claim', [RewardController::class, 'claim'])->whereNumber('id');

    // Sport centre counter (staff with userRole = Admin)
    Route::middleware('admin')->prefix('counter')->group(function () {
        Route::get('/vouchers/{code}', [CounterController::class, 'show']);
        Route::post('/vouchers/{code}/claim', [CounterController::class, 'claim']);
        Route::get('/recent', [CounterController::class, 'recent']);
    });

    // Staff portal
    Route::middleware('admin')->prefix('admin')->group(function () {
        Route::get('/overview', [AdminController::class, 'overview']);
        Route::get('/users', [AdminController::class, 'users']);
        Route::put('/users/{id}/role', [AdminController::class, 'updateRole'])->whereNumber('id');

        // Courts: add / edit / maintenance / delete (archive) / restore
        Route::get('/facilities', [AdminFacilityController::class, 'index']);
        Route::post('/facilities', [AdminFacilityController::class, 'store']);
        Route::put('/facilities/{id}', [AdminFacilityController::class, 'update'])->whereNumber('id');
        Route::put('/facilities/{id}/status', [AdminFacilityController::class, 'status'])->whereNumber('id');
        Route::delete('/facilities/{id}', [AdminFacilityController::class, 'destroy'])->whereNumber('id');
        Route::post('/facilities/{id}/restore', [AdminFacilityController::class, 'restore'])->whereNumber('id');

        // Reports for any dates: summary, records (bookings / matches / vouchers), PDF
        Route::get('/reports', [AdminReportController::class, 'summary']);
        Route::get('/reports/pdf', [AdminReportController::class, 'pdf']);
        Route::get('/reports/{type}', [AdminReportController::class, 'records'])->whereIn('type', ['bookings', 'matches', 'vouchers']);

        // Hourly rates
        Route::get('/pricing', [AdminPricingController::class, 'index']);
        Route::post('/pricing', [AdminPricingController::class, 'store']);
        Route::put('/pricing/{id}', [AdminPricingController::class, 'update'])->whereNumber('id');
        Route::delete('/pricing/{id}', [AdminPricingController::class, 'destroy'])->whereNumber('id');

        // Bookings: list, day schedule, walk-in at the counter, cancel / refund, check-in
        Route::get('/bookings', [AdminController::class, 'bookings']);
        Route::get('/schedule', [AdminBookingController::class, 'schedule']);
        Route::post('/bookings', [AdminBookingController::class, 'store']);
        Route::get('/receipts/{txnID}', [ReceiptController::class, 'staff']); // print at the counter
        Route::post('/bookings/{id}/cancel', [AdminBookingController::class, 'cancel'])->whereNumber('id');
        Route::post('/bookings/{id}/check-in', [AdminBookingController::class, 'checkIn'])->whereNumber('id');
    });
});
