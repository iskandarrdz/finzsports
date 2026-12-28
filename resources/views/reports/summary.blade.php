@php($rm = fn ($n) => 'RM '.number_format($n, 2))
<!doctype html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="utf-8">
    <title>{{ __('Business Report') }}</title>
    @include('receipts._styles')
    <style>
        .sum { margin: 0 -5px; }
        .sum td { width: 25%; padding: 0 5px 10px; }
        .sum .box { height: 50px; }
        .sum .big { font-size: 16px; font-weight: bold; color: #121216; margin-top: 2px; }
        .sum .hint { font-size: 8.5px; color: #6B6E78; margin-top: 2px; }
        .items td { padding: 6px 8px; }
        .items { table-layout: fixed; margin-bottom: 18px; }
        .items .t td { font-weight: bold; background: #F3F4F7; border-top: 2px solid #121216; }
    </style>
</head>
<body>
    <div class="footer">
        <div class="red-rule-thin"></div>
        <div class="inner">
            <table><tr>
                <td><b>FINZ SPORTS</b> · Pura Kencana Clubhouse</td>
                <td style="text-align:right">{{ __('Computer-generated report') }} · {{ $issuedAt->translatedFormat('d M Y, H:i') }}</td>
            </tr></table>
        </div>
    </div>

    <div class="band">
        <table><tr>
            <td style="width:40%">
                @if ($logo)<div class="logo-box"><img src="{{ $logo }}" alt="FINZ Sports"></div>@endif
            </td>
            <td>
                <div class="doc-title">{!! __('Business <span>Report</span>') !!}</div>
                <div class="doc-meta">
                    <b>{{ $r['label'] }}</b><br>
                    {{ __('Prepared by') }} {{ \Illuminate\Support\Str::title(strtolower($staff->userFullName)) }}
                </div>
            </td>
        </tr></table>
    </div>
    <div class="red-rule"></div>

    <div class="page">
        <table class="sum" style="margin-top:20px">
            <tr>
                <td><div class="box"><div class="label">{{ __('Revenue') }}</div><div class="big" style="color:#DC1F26">{{ $rm($r['totals']['revenue']) }}</div></div></td>
                <td><div class="box"><div class="label">{{ __('Paid bookings') }}</div><div class="big">{{ $r['totals']['bookings'] }}</div></div></td>
                <td><div class="box"><div class="label">{{ __('Refunded') }}</div><div class="big">{{ $rm($r['totals']['refunded']) }}</div><div class="hint">{{ __('Bookings') }}: {{ $r['totals']['refundedCount'] }}</div></div></td>
                <td><div class="box"><div class="label">{{ __('Cancelled') }}</div><div class="big">{{ $r['totals']['cancelled'] }}</div>@if ($r['totals']['kept'] > 0)<div class="hint">{{ __('Not refunded') }}: {{ $rm($r['totals']['kept']) }}</div>@endif</div></td>
            </tr>
            <tr>
                <td><div class="box"><div class="label">{{ __('Social matches') }}</div><div class="big">{{ $r['totals']['matches'] }}</div></div></td>
                <td><div class="box"><div class="label">{{ __('Vouchers exchanged') }}</div><div class="big">{{ $r['totals']['vouchersExchanged'] }}</div></div></td>
                <td><div class="box"><div class="label">{{ __('Vouchers collected') }}</div><div class="big">{{ $r['totals']['vouchersCollected'] }}</div></div></td>
                <td></td>
            </tr>
        </table>

        @foreach ([__('Revenue by sport') => $r['bySport'], __('Revenue by court') => $r['byCourt'], __('Payment method') => $r['byMethod'], __('Online and walk-in') => $r['bySource'],
            ($r['chart']['by'] === 'day' ? __('Revenue by day') : __('Revenue by month')) => collect($r['chart']['bars'])->where('bookings', '>', 0)->map(fn ($b) => ['name' => $b['label']] + $b)->all()] as $title => $rows)
            <table class="items">
                <thead><tr><th style="width:60%">{{ $title }}</th><th class="r" style="width:18%">{{ __('Bookings') }}</th><th class="r" style="width:22%">{{ __('Revenue') }}</th></tr></thead>
                <tbody>
                    @forelse ($rows as $row)
                        <tr><td>{{ $row['name'] }}</td><td class="r">{{ $row['bookings'] }}</td><td class="r">{{ $rm($row['revenue']) }}</td></tr>
                    @empty
                        <tr><td colspan="3" class="muted">{{ __('No paid bookings in these dates.') }}</td></tr>
                    @endforelse
                    @if ($rows)
                        <tr class="t"><td>{{ __('Total') }}</td><td class="r">{{ $r['totals']['bookings'] }}</td><td class="r">{{ $rm($r['totals']['revenue']) }}</td></tr>
                    @endif
                </tbody>
            </table>
        @endforeach

        <div class="note">{{ __('Bookings count on the day they are played. Revenue leaves out cancelled and refunded bookings.') }}</div>
    </div>
</body>
</html>
