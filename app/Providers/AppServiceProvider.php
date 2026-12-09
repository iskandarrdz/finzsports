<?php

namespace App\Providers;

use App\Models\PersonalAccessToken;
use App\Support\MongoPresenceVerifier;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Sanctum::usePersonalAccessTokenModel(PersonalAccessToken::class);

        // unique:/exists: validation rules query MongoDB
        $this->app->extend('validation.presence', fn ($verifier, $app) => new MongoPresenceVerifier($app['db']));
    }
}
