<?php

namespace App\Models;

use App\Mail\VerifyEmailMail;
use App\Models\Concerns\UsesIntegerKeys;
use Illuminate\Auth\MustVerifyEmail as VerifiesEmail;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Contracts\Translation\HasLocalePreference;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\HasApiTokens;
use MongoDB\BSON\UTCDateTime;
use MongoDB\Laravel\Auth\User as Authenticatable;

/**
 * Members and staff, stored in the `users` collection.
 * Email verification: `email_verified_at` (Laravel's MustVerifyEmail) and `verificationSentAt` (resend cooldown).
 */
class User extends Authenticatable implements HasLocalePreference, MustVerifyEmail
{
    use HasApiTokens, Notifiable, UsesIntegerKeys, VerifiesEmail;

    /** Minimum seconds between two verification emails to the same member. */
    public const VERIFICATION_COOLDOWN = 60;

    protected $connection = 'mongodb';
    protected $table = 'users';
    protected $primaryKey = 'userID';

    const CREATED_AT = 'dateAdded';
    const UPDATED_AT = 'dateUpdated';

    protected $fillable = [
        'username',
        'userFullName',
        'userEmail',
        'userPhone',
        'residentUnit',
        'password',
    ];

    protected $hidden = [
        'password',
        'googleId', // Google account id (sub), see App\Services\GoogleAccountService
    ];

    protected $attributes = ['userRole' => 'User', 'rewardPoints' => 0];

    protected $appends = ['emailVerified', 'googleLinked', 'sportLevels'];

    /** Language for this member's emails and receipts: "en" or "ms" (EN / BM switch, `locale` field). */
    public function preferredLocale(): string
    {
        return in_array($this->locale, ['en', 'ms'], true) ? $this->locale : config('app.locale', 'en');
    }

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'rewardPoints' => 'integer',
            'emailNewMatches' => 'boolean',      // alerts for new matches that fit sportLevels (unset = off)
            'matchAlertsOnAt' => 'datetime',     // when they were turned on: older matches aren't new
            'matchAlertSentAt' => 'datetime',    // last alert email, at most one a day
            'email_verified_at' => 'datetime',
            'verificationSentAt' => 'datetime',
            'googleLinkedAt' => 'datetime',
        ];
    }

    // Users have no remember_token field.
    public function getRememberTokenName()
    {
        return null;
    }

    /** Finds a member by email (if it contains "@") or username, ignoring case like MySQL did. */
    public static function findByLogin(string $login): ?self
    {
        $field = str_contains($login, '@') ? 'userEmail' : 'username';

        return static::where($field, 'regex', new \MongoDB\BSON\Regex('^'.preg_quote(trim($login)).'$', 'i'))->first();
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'userID', 'userID');
    }

    public function getGoogleLinkedAttribute(): bool
    {
        return ! empty($this->attributes['googleId']);
    }

    /**
     * Favourite sports with the member's level in each, e.g. ["Badminton" => "Intermediate"].
     * Before 30 Dec 2026 there was one skillLevel for every sport in favouriteSports (level may be null).
     */
    public function getSportLevelsAttribute(): array
    {
        // Read from $attributes: Laravel passes no value when it adds this to the JSON ($appends)
        return isset($this->attributes['sportLevels'])
            ? (array) $this->attributes['sportLevels']
            : array_fill_keys((array) ($this->attributes['favouriteSports'] ?? []), $this->attributes['skillLevel'] ?? null);
    }

    // ----- Email verification -----

    public function getEmailVerifiedAttribute(): bool
    {
        return $this->hasVerifiedEmail();
    }

    public function getEmailForVerification(): string
    {
        return (string) $this->userEmail;
    }

    /** Password reset tokens are stored against this (Laravel expects an `email` field). */
    public function getEmailForPasswordReset(): string
    {
        return (string) $this->userEmail;
    }

    public function routeNotificationForMail(): array
    {
        return [$this->userEmail => $this->userFullName];
    }

    /** Called by Laravel on the Registered event. */
    public function sendEmailVerificationNotification(): void
    {
        $this->sendVerificationEmail();
    }

    /**
     * Queues a verification email unless one went out in the last VERIFICATION_COOLDOWN seconds.
     * The cooldown is claimed atomically, so double clicks or parallel requests send only one email.
     */
    public function sendVerificationEmail(): bool
    {
        if ($this->hasVerifiedEmail()) {
            return false;
        }

        $now = now();
        $claimed = static::query()->getQuery()
            ->where('userID', $this->userID)
            ->where(fn ($q) => $q->whereNull('verificationSentAt')
                ->orWhere('verificationSentAt', '<=', new UTCDateTime($now->copy()->subSeconds(self::VERIFICATION_COOLDOWN))))
            ->update(['verificationSentAt' => new UTCDateTime($now)]) > 0;

        if (! $claimed) {
            return false;
        }

        $this->setRawAttributes(array_merge($this->getAttributes(), ['verificationSentAt' => $now]), true);
        Mail::to($this->userEmail, $this->userFullName)->locale($this->preferredLocale())->queue(new VerifyEmailMail($this));

        return true;
    }

    /** Seconds until another verification email may be sent (0 = now). */
    public function verificationCooldownRemaining(): int
    {
        $sentAt = $this->verificationSentAt;

        return $sentAt ? max(0, self::VERIFICATION_COOLDOWN - (int) $sentAt->diffInSeconds(now(), true)) : 0;
    }
}
