<?php

use App\Http\Controllers\EmailVerificationController;
use App\Http\Controllers\GoogleAuthController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web routes
|--------------------------------------------------------------------------
| Every page is served by the same Blade view (resources/views/app.blade.php),
| which loads the React app. React Router (resources/js/app/routes.tsx) then
| renders the matching page. Keep both files in sync when adding a page.
|
| Data/JSON endpoints live in routes/api.php under /api.
*/

$page = fn (string $title) => fn () => view('app', ['title' => $title]);

// Auth
Route::get('/', $page('Login'))->name('login');
Route::get('/register', $page('Register'))->name('register');
Route::get('/forgot-password', $page('Forgot Password'))->name('password.request');
Route::get('/reset-password', $page('Reset Password'))->name('password.reset'); // link in the reset email

// Continue with Google (Socialite). The callback URL must match GOOGLE_REDIRECT_URI in Google Cloud.
Route::middleware('throttle:20,1,google')->group(function () {
    Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->name('google.redirect');
    Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->name('google.callback');
});
Route::get('/auth/google/complete', $page('Signing in'))->name('google.complete');

// Email verification: the link in the email (signed, expiring), then the result page
Route::get('/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])->middleware('throttle:6,1,verify-link')->name('verification.verify');
Route::get('/email/verified', $page('Email Verification'))->name('verification.result');

// User area
Route::prefix('user')->name('user.')->group(function () use ($page) {
    Route::redirect('/', '/user/dashboard');
    Route::get('/dashboard', $page('Dashboard'))->name('dashboard');
    config('services.ai.enabled')
        ? Route::get('/assistant', $page('Assistant'))->name('assistant')
        : Route::redirect('/assistant', '/user/dashboard'); // AI_ASSISTANT in .env
    Route::get('/booking', $page('Book a Facility'))->name('booking');
    Route::get('/booking/confirm', $page('Confirm Booking'))->name('booking.confirm');
    Route::get('/payment', $page('Payment'))->name('payment');
    Route::get('/payment/success', $page('Payment Successful'))->name('payment.success');
    Route::get('/payment/cancelled', $page('Payment Cancelled'))->name('payment.cancelled');
    Route::get('/my-bookings', $page('My Bookings'))->name('bookings');
    Route::get('/matches', $page('Match Lobby'))->name('matches');
    Route::get('/matches/create', $page('Create Match'))->name('matches.create');
    Route::get('/matches/{id}', $page('Match Details'))->whereNumber('id')->name('matches.show');
    Route::get('/rewards', $page('Rewards'))->name('rewards');
    Route::get('/profile', $page('Profile'))->name('profile');
    Route::get('/notifications', $page('Notifications'))->name('notifications');
    Route::get('/verify-email', $page('Verify Your Email'))->name('verification.notice');
    Route::redirect('/settings', '/user/dashboard'); // old page: language and night mode are in the header now
});

// Admin area
Route::prefix('admin')->name('admin.')->group(function () use ($page) {
    Route::redirect('/', '/admin/dashboard');
    Route::redirect('/login', '/')->name('login'); // staff sign in on the normal login page
    Route::get('/dashboard', $page('Admin Dashboard'))->name('dashboard');
    Route::get('/dashboard/users', $page('User Management'))->name('users');
    Route::get('/dashboard/facilities', $page('Facility Management'))->name('facilities');
    Route::get('/dashboard/bookings', $page('Booking Management'))->name('bookings');
    Route::get('/dashboard/reports', $page('Reports'))->name('reports');
    Route::get('/dashboard/vouchers', $page('Voucher Counter'))->name('vouchers');
    Route::get('/dashboard/schedule', $page('Court Schedule'))->name('schedule');
    Route::get('/dashboard/pricing', $page('Pricing'))->name('pricing');
    Route::redirect('/dashboard/settings', '/admin/dashboard'); // old page: language and night mode are in the header now
});

// Unknown pages (but not /api/*) go back to the login page, matching React's "*" route
Route::fallback(function () {
    return request()->is('api/*')
        ? response()->json(['message' => 'Not found.'], 404)
        : redirect('/');
});
