<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Booking and payment need a verified email address (the receipt and reminders go there).
 * Answers with JSON code `email_unverified` so the app can send the member to the verification page.
 */
class EnsureEmailVerified
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user() && ! $request->user()->hasVerifiedEmail()) {
            return response()->json([
                'success' => false,
                'code' => 'email_unverified',
                'message' => __('Please verify your email address before booking or paying.'),
            ], 403);
        }

        return $next($request);
    }
}
