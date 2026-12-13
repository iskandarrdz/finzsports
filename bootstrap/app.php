<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Behind Caddy: trust X-Forwarded-* so URLs and cookies use https
        $middleware->trustProxies(at: '*');

        // English or Bahasa Melayu, as chosen on the Settings page (X-Locale header)
        $middleware->api(prepend: [\App\Http\Middleware\SetLocale::class]);

        $middleware->alias([
            'admin' => \App\Http\Middleware\EnsureAdmin::class, // staff-only API routes
            'verified.email' => \App\Http\Middleware\EnsureEmailVerified::class, // booking + payment need a verified email
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Always answer /api/* errors (validation, 401, 404...) with JSON, never an HTML page
        $exceptions->shouldRenderJsonWhen(fn ($request) => $request->is('api/*'));

        // Database (MongoDB Atlas) unreachable: show a clear message instead of the raw driver error.
        // The full error still goes to storage/logs/laravel.log.
        $exceptions->render(function (\MongoDB\Driver\Exception\ConnectionException $e, $request) {
            if ($request->is('api/*')) {
                return response()->json([
                    'success' => false,
                    'message' => __('The system cannot reach the database right now. Please try again in a moment.'),
                ], 503);
            }
        });
    })->create();
