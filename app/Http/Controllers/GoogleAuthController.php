<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\GoogleAccountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Symfony\Component\HttpFoundation\RedirectResponse as SymfonyRedirect;

/**
 * "Continue with Google" (Laravel Socialite, OAuth 2 with a session-bound state for CSRF protection).
 *
 *   GET  /auth/google/redirect        -> Google consent screen
 *   GET  /auth/google/callback        Google returns here (GOOGLE_REDIRECT_URI)
 *   POST /api/auth/google/exchange    the React app swaps a one-time code for its API token
 *
 * The API token never appears in a URL: the callback hands the browser a single-use code
 * (in the URL fragment, which is not sent to servers or in Referer headers), valid for 2 minutes.
 */
class GoogleAuthController extends Controller
{
    private const CODE_TTL = 120; // seconds

    public function redirect(): SymfonyRedirect|RedirectResponse
    {
        if (! config('services.google.client_id') || ! config('services.google.client_secret') || ! config('services.google.redirect')) {
            return $this->fail('not_configured');
        }

        return Socialite::driver('google')
            ->scopes(['openid', 'email', 'profile'])
            ->with(['prompt' => 'select_account'])
            ->redirect();
    }

    public function callback(Request $request, GoogleAccountService $accounts): RedirectResponse
    {
        if ($request->filled('error')) {
            return $this->fail($request->query('error') === 'access_denied' ? 'cancelled' : 'failed');
        }

        try {
            $google = Socialite::driver('google')->user();
        } catch (InvalidStateException $e) {
            return $this->fail('state'); // expired session, replayed or forged callback
        } catch (\Throwable $e) {
            Log::warning('Google sign-in failed', ['error' => $e->getMessage()]);

            return $this->fail('failed');
        }

        try {
            [$user, $error] = $accounts->resolve($google);
        } catch (\Throwable $e) {
            report($e);

            return $this->fail('failed');
        }

        if (! $user) {
            return $this->fail($error);
        }

        $code = Str::random(64);
        Cache::put(self::cacheKey($code), $user->userID, self::CODE_TTL);

        return redirect('/auth/google/complete#code='.$code);
    }

    /** POST /api/auth/google/exchange { code } -> same response as /api/login */
    public function exchange(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => 'required|string|size:64']);

        $userID = Cache::pull(self::cacheKey($data['code'])); // single use
        $user = $userID ? User::find($userID) : null;

        if (! $user) {
            return response()->json(['success' => false, 'message' => __('This Google sign-in has expired. Please try again.')], 401);
        }

        return response()->json([
            'success' => true,
            'message' => __('Login successful'),
            'token' => $user->createToken('web')->plainTextToken,
            'user' => $user,
        ]);
    }

    private static function cacheKey(string $code): string
    {
        return 'google-login:'.hash('sha256', $code);
    }

    private function fail(string $code): RedirectResponse
    {
        return redirect('/?oauth_error='.$code);
    }
}
