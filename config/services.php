<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    // Google sign-in (Laravel Socialite). Values come only from .env, never from code.
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI'),
    ],

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // AI assistant (Google Gemini, OpenAI-compatible endpoint). Only AI_API_KEY is required.
    'ai' => [
        'key' => env('AI_API_KEY'),
        'url' => env('AI_URL') ?: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
        'model' => env('AI_MODEL') ?: 'gemini-3.1-flash-lite',
        // tried in turn when the model above is overloaded or too slow
        'fallbacks' => env('AI_FALLBACK_MODELS') ?: 'gemini-3.1-flash-lite,gemini-flash-lite-latest,gemini-3.5-flash-lite',
    ],

    // Payment gateway (Stripe Checkout). Keys live in .env only, never in code.
    'stripe' => [
        'key' => env('STRIPE_KEY'),
        'secret' => env('STRIPE_SECRET'),
        'webhook_secret' => env('STRIPE_WEBHOOK_SECRET'),
        'currency' => env('STRIPE_CURRENCY', 'myr'),
        'hold_minutes' => (int) env('STRIPE_HOLD_MINUTES', 30), // court is held while paying (Stripe minimum is 30)
    ],

    /*
    | DuitNow QR (second gateway, independent of Stripe).
    | DUITNOW_DRIVER=simulation  -> local test mode: QR is NOT a real DuitNow code, payments are marked simulated.
    | A real provider driver must be added (from the provider's official API docs) before any other value works.
    */
    'duitnow' => [
        'driver' => env('DUITNOW_DRIVER', 'simulation'),
        'hold_minutes' => (int) env('DUITNOW_HOLD_MINUTES', 15),
        'simulation_secret' => env('DUITNOW_SIMULATION_SECRET'),
    ],

];
