@extends('emails.layout')

@section('title', __('Reset your password'))
@section('preheader', __('Choose a new password for your FINZ Sports account.'))
@section('eyebrow', __('Account security'))
@section('heading', __('Reset your password'))

@section('content')
    <p style="margin:0 0 12px; font-size:15px; line-height:1.6;">
        {{ __('Hi :name,', ['name' => \Illuminate\Support\Str::title(strtolower($user->userFullName))]) }}
    </p>
    <p style="margin:0 0 12px; font-size:15px; line-height:1.6;">
        {{ __('We received a request to reset the password of your FINZ Sports account.') }}
    </p>

    @include('emails._button', ['url' => $url, 'label' => __('Choose a new password')])

    <p style="margin:0 0 12px; font-size:13px; line-height:1.6; color:#6B6E78;">
        {{ __('This link works once and expires in :minutes minutes.', ['minutes' => $minutes]) }}
    </p>
    <p style="margin:0 0 12px; font-size:12px; line-height:1.6; color:#8A8C96; word-break:break-all;">
        {{ __('Button not working? Copy this link into your browser:') }}<br>
        <a href="{{ $url }}" style="color:#DC1F26;">{{ $url }}</a>
    </p>
    <p style="margin:0; font-size:13px; line-height:1.6; color:#6B6E78;">
        {{ __('Didn\'t ask for this? Ignore this email and your password stays the same.') }}
    </p>
@endsection
