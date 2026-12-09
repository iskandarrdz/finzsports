{{-- Bulletproof red button: @include('emails._button', ['url' => ..., 'label' => ...]) --}}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0;">
    <tr><td style="background:#DC1F26; border-radius:10px;">
        <a href="{{ $url }}" target="_blank" style="display:inline-block; padding:13px 26px; color:#ffffff; font-size:14px; font-weight:bold; letter-spacing:1px; text-transform:uppercase; text-decoration:none;">{{ $label }}</a>
    </td></tr>
</table>
