<?php

namespace App\Mail;

use App\Models\Payment;
use App\Models\User;
use App\Services\ReceiptService;
use Illuminate\Mail\Attachment;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Payment confirmed: booking + payment details, with the official PDF receipt attached. */
class BookingReceiptMail extends Mailable
{
    public function __construct(public User $user, public Payment $payment, public array $receipt) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __('Payment received – your FINZ Sports receipt :number', ['number' => $this->receipt['number']]));
    }

    public function content(): Content
    {
        return new Content(view: 'emails.receipt', with: ['r' => $this->receipt]);
    }

    public function attachments(): array
    {
        $pdf = ReceiptService::pdf($this->user, $this->receipt)->output();

        return [
            Attachment::fromData(fn () => $pdf, ReceiptService::filename($this->receipt))->withMime('application/pdf'),
        ];
    }
}
