<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PaymentService;
use App\Services\ReceiptService;
use App\Services\ReportService;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/** Staff portal: past revenue, bookings, matches and vouchers. All take ?from=Y-m-d&to=Y-m-d. */
class AdminReportController extends Controller
{
    private const PER_PAGE = 25;

    /** GET /api/admin/reports : totals, chart and breakdowns */
    public function summary(Request $request): JsonResponse
    {
        return response()->json(['success' => true] + $this->report($request)->summary());
    }

    /** GET /api/admin/reports/{bookings|matches|vouchers}?page= : one page of records, or &all=1 for every one (CSV) */
    public function records(Request $request, string $type): JsonResponse
    {
        $report = $this->report($request);
        $data = $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', Rule::in(ReportService::STATUSES)],
        ]);
        $page = $request->boolean('all') ? null : (int) ($data['page'] ?? 1);

        $result = match ($type) {
            'bookings' => $report->bookingRecords($data['status'] ?? null, $page, self::PER_PAGE),
            'matches' => $report->matchRecords($page, self::PER_PAGE),
            'vouchers' => $report->voucherRecords($page, self::PER_PAGE),
        };

        return response()->json(['success' => true, 'pages' => max(1, (int) ceil($result['total'] / self::PER_PAGE))] + $result);
    }

    /** GET /api/admin/reports/pdf : the summary on paper */
    public function pdf(Request $request): Response
    {
        $r = $this->report($request)->summary();

        return Pdf::loadView('reports.summary', [
            'r' => $r,
            'staff' => $request->user(),
            'logo' => ReceiptService::logo(),
            'issuedAt' => now(),
        ])->setPaper('a4')->download("FINZ-Report-{$r['from']}-to-{$r['to']}.pdf");
    }

    private function report(Request $request): ReportService
    {
        $data = $request->validate([
            'from' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        abort_if(Carbon::parse($data['from'])->addYears(10)->lt($data['to']), 422, __('Choose at most 10 years.'));
        PaymentService::releaseExpiredHolds();

        return new ReportService($data['from'], $data['to']);
    }
}
