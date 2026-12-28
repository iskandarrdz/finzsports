@extends('emails.layout')

@section('title', __('Receipt :number', ['number' => $r['number']]))
@section('preheader', __('Payment of RM :amount received. Your receipt :number is attached.', ['amount' => number_format($r['total'], 2), 'number' => $r['number']]))
@section('eyebrow', __('Payment received'))
@section('heading', __('You\'re booked in!'))

@section('content')
    @php $kv = 'padding:5px 0; font-size:13px;'; @endphp

    <p style="margin:0 0 16px; font-size:15px; line-height:1.6;">
        {{ __('Hi :name, thanks for your payment.', ['name' => \Illuminate\Support\Str::title(strtolower($user->userFullName))]) }}
        {!! __('Your booking is :confirmed and your official receipt is attached as a PDF.', ['confirmed' => '<b style="color:#16A34A;">'.e(__('confirmed')).'</b>']) !!}
    </p>

    @if ($r['matchTitle'])
        <p style="margin:0 0 16px; font-size:14px; line-height:1.6;">
            {!! __(count($r['items']) > 1 ? 'These courts host your social match :title.' : 'This court hosts your social match :title.', ['title' => '<b style="color:#2563EB;">“'.e($r['matchTitle']).'”</b>']) !!}
        </p>
    @endif

    {{-- Booking details --}}
    <p style="margin:18px 0 6px; font-size:11px; font-weight:bold; letter-spacing:1.5px; text-transform:uppercase; color:#8A8C96;">{{ __('Booking details') }}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E3E4E8; border-radius:10px; border-collapse:separate;">
        @foreach ($r['items'] as $i => $item)
            <tr><td style="padding:12px 14px; {{ $i ? 'border-top:1px solid #ECEDF0;' : '' }}">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                    <td style="font-size:14px; line-height:1.5;">
                        <b style="color:#121216;">{{ $item['court'] }}</b>
                        <span style="color:#6B6E78;"> · {{ $item['sport'] }}@if ($item['location']) · {{ $item['location'] }}@endif</span><br>
                        <span style="color:#1C1C22;">{{ $item['date'] }}, {{ $item['time'] }}</span>
                        <span style="color:#6B6E78;"> ({{ $item['hours'] }} {{ __('h') }})</span><br>
                        <span style="font-family:Consolas, monospace; font-size:11px; color:#8A8C96;">{{ $item['ref'] }}</span>
                    </td>
                    <td align="right" style="font-size:14px; font-weight:bold; white-space:nowrap; vertical-align:top;">RM {{ number_format($item['amount'], 2) }}</td>
                </tr></table>
            </td></tr>
        @endforeach
        <tr><td style="padding:12px 14px; background:#DC1F26; color:#ffffff; border-radius:0 0 9px 9px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                <td style="font-size:14px; font-weight:bold; color:#ffffff;">{{ __('Total paid') }}</td>
                <td align="right" style="font-size:18px; font-weight:bold; color:#ffffff;">RM {{ number_format($r['total'], 2) }}</td>
            </tr></table>
        </td></tr>
    </table>

    {{-- Payment details --}}
    <p style="margin:22px 0 6px; font-size:11px; font-weight:bold; letter-spacing:1.5px; text-transform:uppercase; color:#8A8C96;">{{ __('Payment details') }}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="{{ $kv }} color:#6B6E78; width:42%;">{{ __('Receipt no.') }}</td><td style="{{ $kv }} font-weight:bold;">{{ $r['number'] }}</td></tr>
        <tr><td style="{{ $kv }} color:#6B6E78;">{{ __('Transaction ID') }}</td><td style="{{ $kv }} font-weight:bold;">{{ $r['txnID'] }}</td></tr>
        <tr><td style="{{ $kv }} color:#6B6E78;">{{ __('Paid on') }}</td><td style="{{ $kv }} font-weight:bold;">{{ $r['paidAt']->translatedFormat('d M Y, H:i') }}</td></tr>
        <tr><td style="{{ $kv }} color:#6B6E78;">{{ __('Method') }}</td><td style="{{ $kv }} font-weight:bold;">{{ $r['method'] }}@if ($payment->isSimulated) <span style="color:#B45309;">({{ __('test payment') }})</span>@endif</td></tr>
        @if ($r['reference'])
            <tr><td style="{{ $kv }} color:#6B6E78;">{{ __('Reference') }}</td><td style="{{ $kv }} font-weight:bold; font-size:12px; word-break:break-all;">{{ $r['reference'] }}</td></tr>
        @endif
        @unless ($r['guest'])
        <tr><td style="{{ $kv }} color:#6B6E78;">{{ __('Reward points earned') }}</td><td style="{{ $kv }} font-weight:bold; color:#DC1F26;">+{{ $r['points'] }} {{ __('pts') }}</td></tr>
        @endunless
    </table>

    @unless ($r['guest'])
        @include('emails._button', ['url' => url('/user/my-bookings'), 'label' => __('View my bookings')])
    @endunless

    <p style="margin:{{ $r['guest'] ? '22px' : '0' }} 0 6px; padding:12px 14px; background:#F3F4F7; border-left:4px solid #121216; border-radius:6px; font-size:13px; line-height:1.6; color:#4A4D57;">
        {{ __('Please arrive 10 minutes before your session and show this receipt or your booking ID at the counter if asked.') }}
        {{ __('We\'ll also email you a reminder before you play. Court bookings are non-refundable once paid.') }}
    </p>
@endsection
