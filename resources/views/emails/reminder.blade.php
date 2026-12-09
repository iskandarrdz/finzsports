@extends('emails.layout')

@section('title', 'Booking reminder')
@section('preheader', 'Your session starts '.$when.': '.$startsAt.'.')
@section('eyebrow', 'Booking reminder')
@section('heading', $hoursBefore >= 24 ? 'See you tomorrow!' : 'Game time soon!')

@section('content')
    <p style="margin:0 0 16px; font-size:15px; line-height:1.6;">
        Hi {{ \Illuminate\Support\Str::title(strtolower($user->userFullName)) }}, your court session starts
        <b>{{ $when }}</b>.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#121216; border-radius:12px;">
        <tr><td style="padding:18px 20px; color:#ffffff;">
            <p style="margin:0; font-size:11px; font-weight:bold; letter-spacing:2px; text-transform:uppercase; color:#DC1F26;">{{ $date }}</p>
            <p style="margin:4px 0 0; font-size:24px; font-weight:bold; font-style:italic; color:#ffffff;">{{ $time }}</p>
            @if ($matchTitle)
                <p style="margin:6px 0 0; font-size:13px; color:#B9BBC4;">Hosting “{{ $matchTitle }}”</p>
            @endif
        </td></tr>
    </table>

    <p style="margin:20px 0 6px; font-size:11px; font-weight:bold; letter-spacing:1.5px; text-transform:uppercase; color:#8A8C96;">Your court{{ count($courts) > 1 ? 's' : '' }}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E3E4E8; border-radius:10px; border-collapse:separate;">
        @foreach ($courts as $i => $c)
            <tr><td style="padding:11px 14px; font-size:14px; line-height:1.5; {{ $i ? 'border-top:1px solid #ECEDF0;' : '' }}">
                <b>{{ $c['court'] }}</b> <span style="color:#6B6E78;">· {{ $c['sport'] }}@if ($c['location']) · {{ $c['location'] }}@endif</span>
                <span style="float:right; font-family:Consolas, monospace; font-size:11px; color:#8A8C96;">{{ $c['ref'] }}</span>
            </td></tr>
        @endforeach
    </table>

    @include('emails._button', ['url' => url('/user/my-bookings'), 'label' => 'View booking'])

    <p style="margin:0; padding:12px 14px; background:#F3F4F7; border-left:4px solid #DC1F26; border-radius:6px; font-size:13px; line-height:1.6; color:#4A4D57;">
        Please arrive 10 minutes early and show your booking ID{{ $txnID ? ' ('.$txnID.')' : '' }} at the counter if asked.
    </p>
@endsection
