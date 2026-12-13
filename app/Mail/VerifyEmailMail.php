<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\URL;

/** Email-address verification link (signed, expires after auth.verification.expire minutes). */
class VerifyEmailMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /** Account deleted before the queue got to it: drop the email instead of failing. */
    public bool $deleteWhenMissingModels = true;

    public function __construct(public User $user) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __('Verify your email – FINZ Sports'));
    }

    public function content(): Content
    {
        $minutes = (int) Config::get('auth.verification.expire', 60);

        return new Content(view: 'emails.verify', with: [
            // Built when the email is sent, so the expiry counts from delivery, not from queueing
            'url' => URL::temporarySignedRoute('verification.verify', now()->addMinutes($minutes), [
                'id' => $this->user->getKey(),
                'hash' => sha1($this->user->getEmailForVerification()),
            ]),
            'minutes' => $minutes,
        ]);
    }
}
