<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'username' => 'required|string|max:50|unique:users,username',
            'userFullName' => 'required|string|max:100',
            'userEmail' => 'required|email|max:100|unique:users,userEmail',
            'userPhone' => 'nullable|string|max:20',
            'password' => 'required|string|min:6',
        ]);

        $user = User::create([...$data, 'locale' => app()->getLocale()]); // password is hashed by the model cast

        // Sends the verification email (User::sendEmailVerificationNotification). A mail problem
        // must not fail the sign-up: the member can resend from the verification page.
        rescue(fn () => event(new Registered($user)));

        // Signed in straight away so the verification-pending page can offer "Resend"
        return response()->json([
            'success' => true,
            'message' => __('Registration successful. Check your inbox to verify your email.'),
            'token' => $user->createToken('web')->plainTextToken,
            'user' => $user->fresh(),
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        // `login` = email or username (`userEmail` still accepted for older clients)
        $request->merge(['login' => $request->input('login', $request->input('userEmail'))]);
        $data = $request->validate([
            'login' => 'required|string|max:100',
            'password' => 'required|string',
        ]);

        $user = User::findByLogin($data['login']);

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['success' => false, 'message' => __('Invalid email/username or password')], 401);
        }

        return response()->json([
            'success' => true,
            'message' => __('Login successful'),
            'token' => $user->createToken('web')->plainTextToken,
            'user' => $user,
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['success' => true, 'user' => $request->user()]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['success' => true]);
    }
}
