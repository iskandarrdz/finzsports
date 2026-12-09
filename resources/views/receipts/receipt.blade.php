<!doctype html>
<html>
<head>
    <meta charset="utf-8">
    <title>Receipt {{ $r['number'] }}</title>
    @include('receipts._styles')
</head>
<body>
    <div class="footer">
        <div class="red-rule-thin"></div>
        <div class="inner">
            <table><tr>
                <td><b>FINZ SPORTS</b> · Pura Kencana Clubhouse</td>
                <td style="text-align:right">This is a computer-generated receipt. No signature is required.</td>
            </tr></table>
        </div>
    </div>

    <div class="band">
        <table><tr>
            <td style="width:50%">
                @if ($logo)<div class="logo-box"><img src="{{ $logo }}" alt="FINZ Sports"></div>@endif
            </td>
            <td>
                <div class="doc-title">Official <span>Receipt</span></div>
                <div class="doc-meta">
                    Receipt No. <b>{{ $r['number'] }}</b><br>
                    Issued <b>{{ $issuedAt->format('d M Y, H:i') }}</b>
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
                    <div class="label">Billed to</div>
                    <div class="box">
                        <div class="strong">{{ \Illuminate\Support\Str::title(strtolower($user->userFullName)) }}</div>
                        <div class="muted" style="margin-top:3px; line-height:1.6">
                            {{ $user->userEmail }}<br>
                            @if ($user->userPhone){{ $user->userPhone }}<br>@endif
                            @if ($user->residentUnit)Unit {{ $user->residentUnit }} · @endif Member &#64;{{ $user->username }}
                        </div>
                    </div>
                </td>
                <td style="width:52%; padding-left:12px">
                    <div class="label">Payment details</div>
                    <div class="box">
                        <table class="kv">
                            <tr><td class="k">Transaction ID</td><td class="v">{{ $r['txnID'] }}</td></tr>
                            <tr><td class="k">Paid on</td><td class="v">{{ $r['paidAt']->format('d M Y, H:i') }}</td></tr>
                            <tr><td class="k">Method</td><td class="v">{{ $r['method'] }}</td></tr>
                            @if ($r['reference'])<tr><td class="k">Reference</td><td class="v" style="font-size:8.5px">{{ $r['reference'] }}</td></tr>@endif
                            <tr><td class="k">Type</td><td class="v">
                                <span class="tag {{ $r['matchTitle'] ? 'tag-match' : 'tag-court' }}">{{ $r['type'] }}</span>
                            </td></tr>
                        </table>
                    </div>
                </td>
            </tr>
        </table>

        @if ($r['matchTitle'])
            <div style="margin-top:14px" class="muted">Court booked to host the social match <b style="color:#2563EB">“{{ $r['matchTitle'] }}”</b>.</div>
        @endif

        {{-- Items --}}
        <div class="label" style="margin-top:22px">Court bookings</div>
        <table class="items">
            <thead>
                <tr>
                    <th style="width:4%">#</th>
                    <th style="width:30%">Court</th>
                    <th style="width:22%">Date</th>
                    <th style="width:16%">Time</th>
                    <th class="r" style="width:8%">Hours</th>
                    <th class="r" style="width:10%">Rate / h</th>
                    <th class="r" style="width:10%">Amount</th>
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
                        <div class="stamp dark">REFUNDED</div>
                    @else
                        <div class="stamp">PAID</div>
                    @endif
                </td>
                <td style="width:45%">
                    <table class="totals">
                        <tr><td class="muted">Subtotal ({{ count($r['items']) }} court{{ count($r['items']) > 1 ? 's' : '' }})</td><td style="text-align:right">RM {{ number_format($r['total'], 2) }}</td></tr>
                        <tr><td class="muted">Discount</td><td style="text-align:right">RM 0.00</td></tr>
                        <tr class="grand"><td>{{ $r['refunded'] ? 'Total refunded' : 'Total paid' }}</td><td style="text-align:right">RM {{ number_format($r['total'], 2) }}</td></tr>
                        @if (! $r['refunded'])
                            <tr><td class="muted">Reward points earned</td><td style="text-align:right; font-weight:bold; color:#DC1F26">+{{ $r['points'] }} pts</td></tr>
                        @endif
                    </table>
                </td>
            </tr>
        </table>

        <div class="note" style="margin-top:26px">
            <b>Thank you for playing with FINZ Sports!</b><br>
            Please arrive 10 minutes before your session and show this receipt or your booking ID at the counter if asked.
            Court bookings are non-refundable once paid. Opening hours: daily 08:00 – 02:00.
        </div>
    </div>
</body>
</html>
