{{-- Shared FINZ Sports · Pura Kencana Clubhouse email frame. Table layout + inline styles for email clients. --}}
@php
    $logoPath = public_path('images/finz-logo-receipt.jpg');
    $logoSrc = isset($message) && is_file($logoPath) ? $message->embed($logoPath) : asset('images/finz-logo-receipt.jpg');
    $red = '#DC1F26'; $dark = '#121216';
@endphp
<!doctype html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>@yield('title', 'FINZ Sports')</title>
</head>
<body style="margin:0; padding:0; background:#F4F2EE; font-family:Arial, Helvetica, sans-serif; color:#1C1C22;">
    <div style="display:none; max-height:0; overflow:hidden;">@yield('preheader')</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F2EE;">
        <tr><td align="center" style="padding:24px 12px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px; background:#ffffff; border-radius:14px; overflow:hidden;">
                {{-- Header band --}}
                <tr><td style="background:{{ $dark }}; padding:22px 28px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                        <td style="vertical-align:middle;">
                            <span style="display:inline-block; background:#ffffff; border-radius:8px; padding:6px 10px;">
                                <img src="{{ $logoSrc }}" alt="FINZ Sports" height="44" style="display:block; height:44px; border:0;">
                            </span>
                        </td>
                        <td align="right" style="vertical-align:middle; color:#B9BBC4; font-size:11px; letter-spacing:2px; text-transform:uppercase; font-weight:bold;">
                            Pura Kencana<br>Clubhouse
                        </td>
                    </tr></table>
                </td></tr>
                <tr><td style="height:6px; background:{{ $red }}; line-height:6px; font-size:0;">&nbsp;</td></tr>

                {{-- Body --}}
                <tr><td style="padding:30px 28px 10px;">
                    <p style="margin:0 0 4px; font-size:11px; font-weight:bold; letter-spacing:2px; text-transform:uppercase; color:{{ $red }};">@yield('eyebrow')</p>
                    <h1 style="margin:0 0 16px; font-size:26px; line-height:1.15; font-style:italic; text-transform:uppercase; color:{{ $dark }};">@yield('heading')</h1>
                    @yield('content')
                </td></tr>

                {{-- Footer --}}
                <tr><td style="padding:20px 28px 26px;">
                    <p style="margin:0; font-size:12px; color:#8A8C96; line-height:1.6;">
                        Badminton · Futsal · Pickleball — {{ __('open daily 08:00 to 02:00.') }}<br>
                        {{ $user->exists
                            ? __('This email was sent to :email because you have a FINZ Sports account.', ['email' => $user->userEmail])
                            : __('This email was sent to :email because it was given for a FINZ Sports booking.', ['email' => $user->userEmail]) }}
                    </p>
                </td></tr>
                <tr><td style="background:{{ $dark }}; padding:12px 28px; color:#9A9CA6; font-size:11px;">
                    <b style="color:#ffffff;">FINZ SPORTS</b> · Pura Kencana Clubhouse
                </td></tr>
            </table>
        </td></tr>
    </table>
</body>
</html>
