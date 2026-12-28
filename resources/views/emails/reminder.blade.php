@extends('emails.layout')

@section('title', __('Booking reminder'))
@section('preheader', __('Your session starts :when: :at.', ['when' => $when, 'at' => $startsAt]))
@section('eyebrow', __('Booking reminder'))
@section('heading', $hoursBefore >= 24 ? __('See you tomorrow!') : __('Game time soon!'))

@section('content')
    <p style="margin:0 0 16px; font-size:15px; line-height:1.6;">
        {!! __($matchID ? 'Hi :name, the social match you joined starts :when.' : 'Hi :name, your court session starts :when.', ['name' => e(\Illuminate\Support\Str::title(strtolower($user->userFullName))), 'when' => '<b>'.e($when).'</b>']) !!}
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#121216; border-radius:12px;">
        <tr><td style="padding:18px 20px; color:#ffffff;">
            <p style="margin:0; font-size:11px; font-weight:bold; letter-spacing:2px; text-transform:uppercase; color:#DC1F26;">{{ $date }}</p>
            <p style="margin:4px 0 0; font-size:24px; font-weight:bold; font-style:italic; color:#ffffff;">{{ $time }}</p>
            @if ($matchTitle)
                <p style="margin:6px 0 0; font-size:13px; color:#B9BBC4;">{{ $matchID ? __('“:title”, hosted by :host', ['title' => $matchTitle, 'host' => \Illuminate\Support\Str::title(strtolower($hostName ?? ''))]) : __('Hosting “:title”', ['title' => $matchTitle]) }}</p>
            @endif
        </td></tr>
    </table>

    <p style="margin:20px 0 6px; font-size:11px; font-weight:bold; letter-spacing:1.5px; text-transform:uppercase; color:#8A8C96;">{{ $matchID ? (count($courts) > 1 ? __('Courts') : __('Court')) : (count($courts) > 1 ? __('Your courts') : __('Your court')) }}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E3E4E8; border-radius:10px; border-collapse:separate;">
        @foreach ($courts as $i => $c)
            <tr><td style="padding:11px 14px; font-size:14px; line-height:1.5; {{ $i ? 'border-top:1px solid #ECEDF0;' : '' }}">
                <b>{{ $c['court'] }}</b> <span style="color:#6B6E78;">· {{ $c['sport'] }}@if ($c['location']) · {{ $c['location'] }}@endif</span>
                <span style="float:right; font-family:Consolas, monospace; font-size:11px; color:#8A8C96;">{{ $c['ref'] }}</span>
            </td></tr>
        @endforeach
    </table>

    @if ($matchID)
        @include('emails._button', ['url' => url('/user/matches/'.$matchID), 'label' => __('View match')])
    @elseif ($user->exists)
        @include('emails._button', ['url' => url('/user/my-bookings'), 'label' => __('View booking')])
    @else
        <div style="height:20px;"></div>{{-- walk-in guest: no account to open --}}
    @endif

    <p style="margin:0; padding:12px 14px; background:#F3F4F7; border-left:4px solid #DC1F26; border-radius:6px; font-size:13px; line-height:1.6; color:#4A4D57;">
        {{ $matchID ? __('Please arrive 10 minutes early. Can\'t make it? Leave the match so another player can take your slot.') : __('Please arrive 10 minutes early and show your booking ID:txn at the counter if asked.', ['txn' => $txnID ? ' ('.$txnID.')' : '']) }}
    </p>
@endsection
