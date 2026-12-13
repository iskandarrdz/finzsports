<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Email verification for the React app (Sanctum bearer tokens, so no session login is involved).
 *
 *   GET  /email/verify/{id}/{hash}               link in the email (signed + expiring) -> /email/verified?status=...
 *   POST /api/email/verification-notification    resend (signed in, cooldown + rate limit)
 */
class EmailVerificationController extends Controller
{
    /** The signed link itself proves ownership of the inbox, so the member doesn't need to be signed in in this browser. */
    public function verify(Request $request, string $id, string $hash): RedirectResponse
    {
        if (! $request->hasValidSignature()) {
            return $this->result('expired');
        }

        $user = ctype_digit($id) ? User::find((int) $id) : null;
        if (! $user || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            return $this->result('invalid'); // e.g. the email was changed after this link was sent
        }

        if ($user->hasVerifiedEmail()) {
            return $this->result('already');
        }

        $user->markEmailAsVerified();
        event(new Verified($user));

        return $this->result('success');
    }

    public function resend(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return response()->json(['success' => true, 'alreadyVerified' => true, 'message' => __('Your email is already verified.'), 'user' => $user]);
        }

        if (! $user->sendVerificationEmail()) {
            $wait = max(1, $user->fresh()->verificationCooldownRemaining());

            return response()->json([
                'success' => false,
                'message' => __('A verification email was just sent. Please wait :seconds seconds before asking for another.', ['seconds' => $wait]),
                'retryAfter' => $wait,
            ], 429)->header('Retry-After', (string) $wait);
        }

        return response()->json([
            'success' => true,
            'message' => __('A new verification link has been sent to :email.', ['email' => $user->userEmail]),
            'retryAfter' => User::VERIFICATION_COOLDOWN,
        ]);
    }

    private function result(string $status): RedirectResponse
    {
        return redirect('/email/verified?status='.$status);
    }
}
