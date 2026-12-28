<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Middleware\SetLocale;
use App\Services\BookingService;
use App\Services\MatchRecommender;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ProfileController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'userFullName' => 'required|string|max:100',
            'username' => ['required', 'string', 'max:50', Rule::unique('users', 'username')->ignore($user->userID, 'userID')],
            'userEmail' => ['required', 'email', 'max:100', Rule::unique('users', 'userEmail')->ignore($user->userID, 'userID')],
            'userPhone' => 'nullable|string|max:20',
            'residentUnit' => 'nullable|string|max:50',
            'password' => 'nullable|string|min:6',
        ]);

        if (empty($data['password'])) {
            unset($data['password']);
        }

        // A new email address has to be verified again before the next booking
        $emailChanged = strcasecmp($data['userEmail'], (string) $user->userEmail) !== 0;
        if ($emailChanged) {
            $user->forceFill(['email_verified_at' => null, 'verificationSentAt' => null]);
        }

        $user->update($data);

        if ($emailChanged) {
            rescue(fn () => $user->sendVerificationEmail());
        }

        return response()->json([
            'success' => true,
            'message' => $emailChanged
                ? __('Profile updated. We sent a verification link to :email; verify it before your next booking.', ['email' => $user->userEmail])
                : __('Profile updated successfully'),
            'emailChanged' => $emailChanged,
            'user' => $user->fresh(),
        ]);
    }

    /** PUT /api/profile/match-preferences: what "Recommended for you" in the match lobby uses. */
    public function matchPreferences(Request $request): JsonResponse
    {
        $data = $request->validate([
            'favouriteSports' => 'present|array',
            'favouriteSports.*' => ['distinct', Rule::in(array_keys(BookingService::SPORTS))],
            'skillLevel' => ['present', 'nullable', Rule::in(MatchRecommender::LEVELS)],
            'recommendMatches' => 'required|boolean',
        ]);

        $user = $request->user();
        $user->forceFill($data)->save();

        return response()->json(['success' => true, 'message' => __('Match preferences saved.'), 'user' => $user->fresh()]);
    }

    /** PUT /api/profile/locale {locale: "en"|"ms"}: remembered for emails and PDF receipts. */
    public function locale(Request $request): JsonResponse
    {
        $data = $request->validate(['locale' => ['required', Rule::in(SetLocale::SUPPORTED)]]);

        $request->user()->forceFill(['locale' => $data['locale']])->save();

        return response()->json(['success' => true, 'locale' => $data['locale']]);
    }
}
