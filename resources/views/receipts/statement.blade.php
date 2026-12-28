<!doctype html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="utf-8">
    <title>{{ __('Booking Statement') }}</title>
    @include('receipts._styles')
    <style>
        .sum td { width: 25%; padding: 0 5px; }
        .sum .box { text-align: left; }
        .sum .big { font-size: 17px; font-weight: bold; color: #121216; margin-top: 2px; }
        .items tr.sizer td { padding: 0; border: 0; height: 0; }
        .txn-head td { background: #F3F4F7; padding: 7px 8px; font-size: 9px; border-top: 2px solid #121216; }
    </style>
</head>
<body>
    <div class="footer">
        <div class="red-rule-thin"></div>
        <div class="inner">
            <table><tr>
                <td><b>FINZ SPORTS</b> · Pura Kencana Clubhouse</td>
                <td style="text-align:right">{{ __('Computer-generated statement') }} · {{ $issuedAt->translatedFormat('d M Y, H:i') }}</td>
            </tr></table>
        </div>
    </div>

    <div class="band">
        <table><tr>
            <td style="width:50%">
                @if ($logo)<div class="logo-box"><img src="{{ $logo }}" alt="FINZ Sports"></div>@endif
            </td>
            <td>
                <div class="doc-title">{!! __('Booking <span>Statement</span>') !!}</div>
                <div class="doc-meta">
                    {{ __('Member') }} <b>{{ \Illuminate\Support\Str::title(strtolower($user->userFullName)) }}</b><br>
                    {{ $user->userEmail }} · &#64;{{ $user->username }}
                </div>
            </td>
        </tr></table>
    </div>
    <div class="red-rule"></div>

    <div class="page">
        <table class="sum" style="margin-top:22px">
            <tr>
                <td><div class="box"><div class="label">{{ __('Court bookings') }}</div><div class="big">{{ $totals['count'] }}</div></div></td>
                <td><div class="box"><div class="label">{{ __('Hours booked') }}</div><div class="big">{{ $totals['hours'] }}</div></div></td>
                <td><div class="box"><div class="label">{{ __('Total paid') }}</div><div class="big" style="color:#DC1F26">RM {{ number_format($totals['paid'], 2) }}</div></div></td>
                @if ($totals['refunded'] > 0){{-- old records only: bookings are non-refundable --}}
                <td><div class="box"><div class="label">{{ __('Refunded') }}</div><div class="big">RM {{ number_format($totals['refunded'], 2) }}</div></div></td>
                @endif
            </tr>
        </table>

        <div class="label" style="margin-top:22px">{{ __('All paid court bookings') }}</div>
        <table class="items" style="table-layout:fixed">
            <thead>
                <tr>
                    <th style="width:30%">{{ __('Court') }}</th>
                    <th style="width:22%">{{ __('Date') }}</th>
                    <th style="width:18%">{{ __('Time') }}</th>
                    <th class="r" style="width:8%">{{ __('Hours') }}</th>
                    <th class="r" style="width:10%">{{ __('Rate / h') }}</th>
                    <th class="r" style="width:12%">{{ __('Amount') }}</th>
                </tr>
            </thead>
        </table>
                @foreach ($receipts as $r)
                <div class="keep"><table class="items" style="table-layout:fixed">
                <tbody>
                    {{-- zero-height row fixes the column widths to match the header --}}
                    <tr class="sizer"><td style="width:30%"></td><td style="width:22%"></td><td style="width:18%"></td><td style="width:8%"></td><td style="width:10%"></td><td style="width:12%"></td></tr>
                    <tr class="txn-head">
                        <td colspan="4">
                            <b>{{ $r['number'] }}</b> &nbsp;·&nbsp; {{ $r['txnID'] }} &nbsp;·&nbsp; {{ __('paid') }} {{ $r['paidAt']->translatedFormat('d M Y') }}
                            &nbsp;<span class="tag {{ $r['matchTitle'] ? 'tag-match' : 'tag-court' }}">{{ $r['matchTitle'] ? __('Match: :title', ['title' => $r['matchTitle']]) : __('Court Booking') }}</span>
                        </td>
                        <td colspan="2" style="text-align:right; font-weight:bold">
                            @if ($r['refunded'])<span style="color:#6B6E78">{{ mb_strtoupper(__('Refunded')) }}</span>@else RM {{ number_format($r['total'], 2) }}@endif
                        </td>
                    </tr>
                    @foreach ($r['items'] as $item)
                        <tr>
                            <td><b>{{ $item['court'] }}</b> <span class="muted">· {{ $item['sport'] }}</span><br><span class="ref">{{ $item['ref'] }}</span></td>
                            <td>{{ $item['date'] }}</td>
                            <td>{{ $item['time'] }}</td>
                            <td class="r">{{ $item['hours'] }}</td>
                            <td class="r">{{ number_format($item['rate'], 2) }}</td>
                            <td class="r" @if ($r['refunded']) style="text-decoration:line-through; color:#8A8C96" @endif>{{ number_format($item['amount'], 2) }}</td>
                        </tr>
                    @endforeach
                </tbody>
                </table></div>
                @endforeach

        <table class="totals" style="width:45%; margin-left:55%; margin-top:16px">
            <tr class="grand"><td>{{ __('Total paid') }}</td><td style="text-align:right">RM {{ number_format($totals['paid'], 2) }}</td></tr>
        </table>

        <div class="note" style="margin-top:24px">
            {!! __('Each transaction above has its own official receipt, which you can download from :page.', ['page' => '<b>'.e(__('My Bookings')).'</b>']) !!}
            {{ __('Court bookings are non-refundable once paid.') }}
        </div>
    </div>
</body>
</html>
