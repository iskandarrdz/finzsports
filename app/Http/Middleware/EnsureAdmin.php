<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Only users with userRole = 'Admin' (sport centre staff) may continue. */
class EnsureAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->userRole !== 'Admin') {
            return response()->json(['success' => false, 'message' => __('Staff access only.')], 403);
        }

        return $next($request);
    }
}
