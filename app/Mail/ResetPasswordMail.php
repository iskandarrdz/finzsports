<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Link to choose a new password. Encrypted in the queue because it carries the reset token. */
class ResetPasswordMail extends Mailable implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable, SerializesModels;

    public bool $deleteWhenMissingModels = true;

    public function __construct(public User $user, private string $token) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __('Reset your password – FINZ Sports'));
    }

    public function content(): Content
    {
        return new Content(view: 'emails.reset-password', with: [
            'url' => url('/reset-password').'?'.http_build_query(['token' => $this->token, 'email' => $this->user->userEmail]),
            'minutes' => (int) config('auth.passwords.users.expire', 60),
        ]);
    }
}
