<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\ResetPasswordMail;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;

/** Forgotten password: an emailed link (one use, 60 minutes) that lets the member set a new one. */
class PasswordResetController extends Controller
{
    /** POST /api/forgot-password  { email } : the answer never reveals whether the account exists. */
    public function send(Request $request): JsonResponse
    {
        $email = $request->validate(['email' => 'required|email|max:100'])['email'];
        $user = User::findByLogin($email);

        // At most one email a minute per account (auth.passwords.users.throttle)
        if ($user && ! Password::getRepository()->recentlyCreatedToken($user)) {
            Mail::to($user->userEmail, $user->userFullName)->locale($user->preferredLocale())
                ->queue(new ResetPasswordMail($user, Password::createToken($user)));
        }

        return response()->json([
            'success' => true,
            'message' => __('If that email has an account, a reset link is on its way. Check your inbox and spam folder.'),
        ]);
    }

    /** POST /api/reset-password  { email, token, password, password_confirmation } */
    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => 'required|email|max:100',
            'token' => 'required|string|max:100',
            'password' => 'required|string|min:6|confirmed',
        ]);
        $user = User::findByLogin($data['email']);

        if (! $user || ! Password::tokenExists($user, $data['token'])) {
            return response()->json(['success' => false, 'message' => __('This reset link is invalid or has expired. Please request a new one.')], 422);
        }

        $user->forceFill(['password' => $data['password']])->save(); // hashed by the model cast
        Password::deleteToken($user);
        $user->tokens()->delete(); // signs out every device

        return response()->json(['success' => true, 'message' => __('Your password has been changed. Please sign in.')]);
    }
}
