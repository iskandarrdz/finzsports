<?php

namespace App\Services;

use App\Models\PersonalAccessToken;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Laravel\Socialite\Contracts\User as GoogleUser;
use MongoDB\Driver\Exception\BulkWriteException;

/**
 * Turns a Google profile into a FINZ member: signs in the linked account, links an existing
 * account with the same email, or registers a new member.
 *
 * Security rules:
 *  - accounts are matched by Google's stable user id (`sub`, stored as `googleId`) first;
 *  - an existing account is linked by email only when Google says email_verified = true;
 *  - linking to an account whose email was never verified also replaces its password and signs
 *    out its sessions, so someone who pre-registered another person's email can't keep access;
 *  - a FINZ email is only marked verified when Google confirms email_verified = true;
 *  - roles are never changed here.
 */
class GoogleAccountService
{
    /** @return array{0: ?User, 1: ?string}  [user, error code] */
    public function resolve(GoogleUser $google): array
    {
        $googleId = (string) $google->getId();
        $email = strtolower(trim((string) $google->getEmail()));
        $verified = self::emailVerified($google);

        if ($googleId === '' || $email === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return [null, 'no_email'];
        }

        // 1. Already linked
        if ($user = User::where('googleId', $googleId)->first()) {
            if ($verified && ! $user->hasVerifiedEmail() && strcasecmp($user->userEmail, $email) === 0) {
                $user->markEmailAsVerified();
            }

            return [$user, null];
        }

        // 2. Existing email/password account with the same email
        if ($user = User::findByLogin($email)) {
            if (! $verified) {
                return [null, 'unverified_email']; // can't prove the Google account owns this inbox
            }
            if ($user->googleId && $user->googleId !== $googleId) {
                return [null, 'linked_other'];
            }

            return [$this->link($user, $googleId), null];
        }

        // 3. New member
        try {
            return [$this->register($google, $googleId, $email, $verified), null];
        } catch (BulkWriteException $e) {
            // Two callbacks raced on the same new account: the other one created it
            if ($user = User::where('googleId', $googleId)->first()) {
                return [$user, null];
            }
            throw $e;
        }
    }

    /** Google's userinfo `email_verified` must be exactly true. */
    public static function emailVerified(GoogleUser $google): bool
    {
        $raw = method_exists($google, 'getRaw') ? $google->getRaw() : [];
        $flag = $raw['email_verified'] ?? null;

        return $flag === true || $flag === 'true';
    }

    private function link(User $user, string $googleId): User
    {
        $wasUnverified = ! $user->hasVerifiedEmail();

        $user->forceFill(['googleId' => $googleId, 'googleLinkedAt' => now()]);
        if ($wasUnverified) {
            // Nobody had proven this inbox: lock out whoever set the old password
            $user->forceFill(['password' => Str::random(64)]);
        }
        $user->save();

        if ($wasUnverified) {
            PersonalAccessToken::where('tokenable_id', $user->userID)->delete();
            $user->markEmailAsVerified();
            Log::notice('Google sign-in linked to an unverified account; password reset and sessions revoked', ['userID' => $user->userID]);
        }

        return $user;
    }

    private function register(GoogleUser $google, string $googleId, string $email, bool $verified): User
    {
        $user = new User([
            'username' => self::uniqueUsername($email),
            'userFullName' => Str::limit(trim((string) $google->getName()) ?: Str::before($email, '@'), 100, ''),
            'userEmail' => $email,
            'password' => Str::random(64), // Google-only until the member sets a password
        ]);
        $user->forceFill(['googleId' => $googleId, 'googleLinkedAt' => now()]);
        $user->save();

        if ($verified) {
            $user->markEmailAsVerified();
        } else {
            rescue(fn () => event(new Registered($user))); // normal verification email
        }

        return $user->fresh();
    }

    /** "Iskandar.RDZ+x@gmail.com" -> "iskandar.rdzx", then "iskandar.rdzx2"... if taken. */
    public static function uniqueUsername(string $email): string
    {
        $base = Str::limit(preg_replace('/[^a-z0-9._]/', '', strtolower(Str::before($email, '@'))) ?: 'player', 40, '');
        $name = $base;
        for ($i = 2; User::findByLogin($name); $i++) {
            $name = $base.($i < 100 ? $i : random_int(100, 999999));
        }

        return $name;
    }
}
