@extends('emails.layout')

@section('title', __('Verify your email'))
@section('preheader', __('Confirm your email to start booking courts at FINZ Sports.'))
@section('eyebrow', __('One last step'))
@section('heading', __('Verify your email'))

@section('content')
    <p style="margin:0 0 12px; font-size:15px; line-height:1.6;">
        {{ __('Hi :name,', ['name' => \Illuminate\Support\Str::title(strtolower($user->userFullName))]) }}
    </p>
    <p style="margin:0 0 12px; font-size:15px; line-height:1.6;">
        {!! __('Welcome to FINZ Sports! Please confirm that :email is your email address.', ['email' => '<b>'.e($user->userEmail).'</b>']) !!}
        {{ __('Once it\'s verified you can book courts, pay online and host matches.') }}
    </p>

    @include('emails._button', ['url' => $url, 'label' => __('Verify my email')])

    <p style="margin:0 0 12px; font-size:13px; line-height:1.6; color:#6B6E78;">
        {!! __('This link expires in :minutes minutes. If it has expired, sign in and press :button to get a new one.', ['minutes' => $minutes, 'button' => '<b>'.e(__('Resend verification email')).'</b>']) !!}
    </p>
    <p style="margin:0 0 12px; font-size:12px; line-height:1.6; color:#8A8C96; word-break:break-all;">
        {{ __('Button not working? Copy this link into your browser:') }}<br>
        <a href="{{ $url }}" style="color:#DC1F26;">{{ $url }}</a>
    </p>
    <p style="margin:0; font-size:13px; line-height:1.6; color:#6B6E78;">
        {{ __('Didn\'t create an account? You can ignore this email.') }}
    </p>
@endsection
