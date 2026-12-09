<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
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
                ? "Profile updated. We sent a verification link to {$user->userEmail}; verify it before your next booking."
                : 'Profile updated successfully',
            'emailChanged' => $emailChanged,
            'user' => $user->fresh(),
        ]);
    }
}
