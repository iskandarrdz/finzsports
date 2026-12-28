<!doctype html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="utf-8">
    <title>{{ __('Receipt :number', ['number' => $r['number']]) }}</title>
    @include('receipts._styles')
</head>
<body>
    <div class="footer">
        <div class="red-rule-thin"></div>
        <div class="inner">
            <table><tr>
                <td><b>FINZ SPORTS</b> · Pura Kencana Clubhouse</td>
                <td style="text-align:right">{{ __('This is a computer-generated receipt. No signature is required.') }}</td>
            </tr></table>
        </div>
    </div>

    <div class="band">
        <table><tr>
            <td style="width:50%">
                @if ($logo)<div class="logo-box"><img src="{{ $logo }}" alt="FINZ Sports"></div>@endif
            </td>
            <td>
                <div class="doc-title">{!! __('Official <span>Receipt</span>') !!}</div>
                <div class="doc-meta">
                    {{ __('Receipt No.') }} <b>{{ $r['number'] }}</b><br>
                    {{ __('Issued') }} <b>{{ $issuedAt->translatedFormat('d M Y, H:i') }}</b>
                </div>
            </td>
        </tr></table>
    </div>
    <div class="red-rule"></div>

    <div class="page">
        {{-- Billed to / payment --}}
        <table style="margin-top:24px">
            <tr>
                <td style="width:48%; padding-right:12px">
                    <div class="label">{{ __('Billed to') }}</div>
                    <div class="box">
                        <div class="strong">{{ \Illuminate\Support\Str::title(strtolower($user->userFullName)) }}</div>
                        <div class="muted" style="margin-top:3px; line-height:1.6">
                            @if ($user->userEmail){{ $user->userEmail }}<br>@endif
                            @if ($user->userPhone){{ $user->userPhone }}<br>@endif
                            @if ($user->residentUnit){{ __('Unit') }} {{ $user->residentUnit }} · @endif @if ($r['guest']){{ __('Walk-in guest') }}@else{{ __('Member') }} &#64;{{ $user->username }}@endif
                        </div>
                    </div>
                </td>
                <td style="width:52%; padding-left:12px">
                    <div class="label">{{ __('Payment details') }}</div>
                    <div class="box">
                        <table class="kv">
                            <tr><td class="k">{{ __('Transaction ID') }}</td><td class="v">{{ $r['txnID'] }}</td></tr>
                            <tr><td class="k">{{ __('Paid on') }}</td><td class="v">{{ $r['paidAt']->translatedFormat('d M Y, H:i') }}</td></tr>
                            <tr><td class="k">{{ __('Method') }}</td><td class="v">{{ $r['method'] }}</td></tr>
                            @if ($r['reference'])<tr><td class="k">{{ __('Reference') }}</td><td class="v" style="font-size:8.5px">{{ $r['reference'] }}</td></tr>@endif
                            <tr><td class="k">{{ __('Type') }}</td><td class="v">
                                <span class="tag {{ $r['matchTitle'] ? 'tag-match' : 'tag-court' }}">{{ $r['type'] }}</span>
                            </td></tr>
                        </table>
                    </div>
                </td>
            </tr>
        </table>

        @if ($r['matchTitle'])
            <div style="margin-top:14px" class="muted">{!! __(count($r['items']) > 1 ? 'Courts booked to host the social match :title.' : 'Court booked to host the social match :title.', ['title' => '<b style="color:#2563EB">“'.e($r['matchTitle']).'”</b>']) !!}</div>
        @endif

        {{-- Items --}}
        <div class="label" style="margin-top:22px">{{ __('Court bookings') }}</div>
        <table class="items">
            <thead>
                <tr>
                    <th style="width:4%">#</th>
                    <th style="width:30%">{{ __('Court') }}</th>
                    <th style="width:22%">{{ __('Date') }}</th>
                    <th style="width:16%">{{ __('Time') }}</th>
                    <th class="r" style="width:8%">{{ __('Hours') }}</th>
                    <th class="r" style="width:10%">{{ __('Rate / h') }}</th>
                    <th class="r" style="width:10%">{{ __('Amount') }}</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($r['items'] as $i => $item)
                    <tr class="{{ $i % 2 ? 'alt' : '' }}">
                        <td class="muted">{{ $i + 1 }}</td>
                        <td>
                            <b>{{ $item['court'] }}</b><br>
                            <span class="muted">{{ $item['sport'] }}@if ($item['location']) · {{ $item['location'] }}@endif</span><br>
                            <span class="ref">{{ $item['ref'] }}</span>
                        </td>
                        <td>{{ $item['date'] }}</td>
                        <td>{{ $item['time'] }}</td>
                        <td class="r">{{ $item['hours'] }}</td>
                        <td class="r">{{ number_format($item['rate'], 2) }}</td>
                        <td class="r"><b>{{ number_format($item['amount'], 2) }}</b></td>
                    </tr>
                @endforeach
            </tbody>
        </table>

        {{-- Totals + stamp --}}
        <table style="margin-top:16px">
            <tr>
                <td style="width:55%; padding-top:14px; padding-left:10px">
                    @if ($r['refunded'])
                        <div class="stamp dark">{{ mb_strtoupper(__('Refunded')) }}</div>
                    @else
                        <div class="stamp">{{ mb_strtoupper(__('Paid')) }}</div>
                    @endif
                </td>
                <td style="width:45%">
                    <table class="totals">
                        <tr><td class="muted">{{ trans_choice('Subtotal (:n court)|Subtotal (:n courts)', count($r['items']), ['n' => count($r['items'])]) }}</td><td style="text-align:right">RM {{ number_format($r['total'], 2) }}</td></tr>
                        <tr><td class="muted">{{ __('Discount') }}</td><td style="text-align:right">RM 0.00</td></tr>
                        <tr class="grand"><td>{{ $r['refunded'] ? __('Total refunded') : __('Total paid') }}</td><td style="text-align:right">RM {{ number_format($r['total'], 2) }}</td></tr>
                        @if (! $r['refunded'] && ! $r['guest'])
                            <tr><td class="muted">{{ __('Reward points earned') }}</td><td style="text-align:right; font-weight:bold; color:#DC1F26">+{{ $r['points'] }} {{ __('pts') }}</td></tr>
                        @endif
                    </table>
                </td>
            </tr>
        </table>

        <div class="note" style="margin-top:26px">
            <b>{{ __('Thank you for playing with FINZ Sports!') }}</b><br>
            {{ __('Please arrive 10 minutes before your session and show this receipt or your booking ID at the counter if asked.') }}
            {{ __('Court bookings are non-refundable once paid. Opening hours: daily 08:00 – 02:00.') }}
        </div>
    </div>
</body>
</html>
