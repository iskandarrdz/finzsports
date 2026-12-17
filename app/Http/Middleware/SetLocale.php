<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Answers every API request in the language the member chose with the EN / BM switch.
 * The React app sends it as the X-Locale header ("en" or "ms"); messages come from lang/ms.json
 * and dates use Carbon's Malay month and day names.
 */
class SetLocale
{
    public const SUPPORTED = ['en', 'ms'];

    public function handle(Request $request, Closure $next): Response
    {
        $locale = $request->header('X-Locale');

        if (in_array($locale, self::SUPPORTED, true)) {
            app()->setLocale($locale);
        }

        return $next($request);
    }
}
