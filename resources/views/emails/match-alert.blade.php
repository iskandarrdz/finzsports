@extends('emails.layout')

@section('title', __('New matches for you'))
@section('preheader', collect($items)->pluck('title')->implode(', '))
@section('eyebrow', __('Fits your sport and skill'))
@section('heading', count($items) > 1 ? __('New matches for you') : __('A new match for you'))

@section('content')
    <p style="margin:0 0 16px; font-size:15px; line-height:1.6;">
        {{ __(count($items) > 1 ? 'Hi :name, these social matches fit your sport and skill level.' : 'Hi :name, this social match fits your sport and skill level.', ['name' => \Illuminate\Support\Str::title(strtolower($user->userFullName))]) }}
    </p>

    @foreach ($items as $m)
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px; border:1px solid #E3E4E8; border-left:4px solid #2563EB; border-radius:10px; border-collapse:separate;">
            <tr><td style="padding:16px 18px; font-size:14px; line-height:1.6; color:#4A4D57;">
                <p style="margin:0; font-size:11px; font-weight:bold; letter-spacing:1.5px; text-transform:uppercase; color:#2563EB;">{{ $m['sport'] }} · {{ $m['level'] }}</p>
                <p style="margin:2px 0 6px; font-size:19px; font-weight:bold; font-style:italic; color:#121216;">{{ $m['title'] }}</p>
                {{ $m['when'] }}<br>
                {{ $m['courts'] }}<br>
                {{ __('Hosted by :host', ['host' => $m['host']]) }} · <b>{{ trans_choice(':n slot left|:n slots left', $m['slots'], ['n' => $m['slots']]) }}</b>
                @if ($m['description'])
                    <p style="margin:8px 0 0; font-size:13px; color:#6B6E78;">{{ $m['description'] }}</p>
                @endif
                <p style="margin:12px 0 0;"><a href="{{ url('/user/matches/'.$m['id']) }}" target="_blank" style="display:inline-block; padding:10px 20px; background:#2563EB; border-radius:8px; color:#ffffff; font-size:13px; font-weight:bold; text-decoration:none;">{{ __('View match') }}</a></p>
            </td></tr>
        </table>
    @endforeach

    <p style="margin:18px 0 0; padding:12px 14px; background:#F3F4F7; border-radius:6px; font-size:13px; line-height:1.6; color:#4A4D57;">
        {{ __('You get at most one of these emails a day.') }}
        <a href="{{ url('/user/profile') }}#match-preferences" target="_blank" style="color:#2563EB; font-weight:bold;">{{ __('Change or turn off') }}</a>
    </p>
@endsection
