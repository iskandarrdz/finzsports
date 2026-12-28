<?php

namespace App\Services;

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\MatchController;
use App\Models\Booking;
use App\Models\GameMatch;
use App\Models\Payment;
use App\Models\RewardRedemption;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Staff reports for any range of dates (both included).
 *
 * Bookings and matches count on the day they are played, like the Overview page. Revenue is what
 * was paid for bookings that were not cancelled; old simulated test payments are never counted.
 */
class ReportService
{
    /** Up to this many days the chart has one bar a day, otherwise one a month. */
    private const DAILY_UP_TO = 62;

    /** Filters for the bookings list. */
    public const STATUSES = ['paid', 'refunded', 'cancelled', 'unpaid'];

    public function __construct(private string $from, private string $to) {}

    /** Totals, chart and breakdowns. */
    public function summary(): array
    {
        $all = $this->bookings()->with('facility')->get();
        $paid = $all->filter(fn (Booking $b) => $b->paymentStatus === 'Paid' && $b->bookingStatus !== 'Cancelled')->values();
        $refunded = $all->where('paymentStatus', 'Refunded');
        $kept = $all->filter(fn (Booking $b) => $b->paymentStatus === 'Paid' && $b->bookingStatus === 'Cancelled'); // cancelled by staff without a refund
        $methods = $this->methods($paid);
        [$exchanged, $collected] = $this->voucherQueries();

        return [
            'from' => $this->from,
            'to' => $this->to,
            'label' => $this->label(),
            'totals' => [
                'revenue' => self::sum($paid),
                'bookings' => $paid->count(),
                'refunded' => self::sum($refunded),
                'refundedCount' => $refunded->count(),
                'cancelled' => $refunded->count() + $kept->count(),
                'kept' => self::sum($kept),
                'matches' => $this->matches()->where('matchStatus', '!=', 'Cancelled')->count(),
                'vouchersExchanged' => $exchanged->count(),
                'vouchersCollected' => $collected->count(),
            ],
            'chart' => $this->chart($paid),
            'bySport' => self::group($paid, fn (Booking $b) => $b->facility ? __(BookingService::sportOf($b->facility->facilityType)) : __('Not recorded')),
            'byCourt' => self::group($paid, fn (Booking $b) => $b->facility?->facilityName ?? __('Not recorded')),
            'byMethod' => self::group($paid, fn (Booking $b) => $methods[$b->transactionID] ?? __('Not recorded')),
            'bySource' => self::group($paid, fn (Booking $b) => $b->source === 'Counter' ? __('Walk-in') : __('Online')),
        ];
    }

    /** Bookings played in the range, latest first. */
    public function bookingRecords(?string $status, ?int $page, int $perPage): array
    {
        $query = $this->bookings();
        match ($status) {
            'paid' => $query->where('paymentStatus', 'Paid')->where('bookingStatus', '!=', 'Cancelled'),
            'refunded' => $query->where('paymentStatus', 'Refunded'),
            'cancelled' => $query->where('bookingStatus', 'Cancelled')->whereIn('paymentStatus', ['Paid', 'Refunded']),
            'unpaid' => $query->whereNotIn('paymentStatus', ['Paid', 'Refunded']),
            default => null,
        };
        $total = (clone $query)->count();
        $rows = $query->with(['facility', 'user', 'match.courts'])
            ->orderByDesc('bookingDate')->orderByDesc('startTime')->orderByDesc('bookingID')
            ->when($page, fn ($q) => $q->skip(($page - 1) * $perPage)->take($perPage))->get();
        $methods = $this->methods($rows);

        return ['total' => $total, 'rows' => $rows->map(fn (Booking $b) => AdminController::presentBooking($b) + ['method' => $methods[$b->transactionID] ?? null])->all()];
    }

    /** Social matches whose courts were paid for, latest first. */
    public function matchRecords(?int $page, int $perPage): array
    {
        $matches = $this->matches()->with(['booking.facility', 'courts.facility', 'host'])->get()
            ->filter(fn (GameMatch $m) => $m->booking?->facility !== null)
            ->sortByDesc(fn (GameMatch $m) => [$m->booking->bookingDate, $m->booking->startTime])->values();

        return ['total' => $matches->count(), 'rows' => self::slice($matches, $page, $perPage)->map(fn (GameMatch $m) => MatchController::present($m, 0))->values()->all()];
    }

    /** Vouchers exchanged or collected in the range, latest first. */
    public function voucherRecords(?int $page, int $perPage): array
    {
        $vouchers = RewardRedemption::with(['reward', 'user'])
            ->where(fn (Builder $q) => $q->whereBetween('dateAdded', $this->moments())->orWhereBetween('claimedAt', $this->moments()))
            ->orderByDesc('dateAdded')->get()
            ->filter(fn (RewardRedemption $v) => $v->reward !== null)->values();

        return ['total' => $vouchers->count(), 'rows' => self::slice($vouchers, $page, $perPage)->map(fn (RewardRedemption $v) => $v->toVoucher() + [
            'memberName' => $v->user?->userFullName,
            'memberUsername' => $v->user?->username,
        ])->values()->all()];
    }

    /** "1 Dec 2026 – 31 Dec 2026" */
    public function label(): string
    {
        $day = fn (string $d) => Carbon::parse($d)->translatedFormat('j M Y');

        return $this->from === $this->to ? $day($this->from) : $day($this->from).' – '.$day($this->to);
    }

    private function bookings(): Builder
    {
        return Booking::realMoney()->whereBetween('bookingDate', [$this->from, $this->to]);
    }

    private function matches(): Builder
    {
        $ids = $this->bookings()->whereIn('paymentStatus', ['Paid', 'Refunded'])->whereNotNull('matchID')->pluck('matchID')->unique()->values()->all();

        return GameMatch::whereIn('matchID', $ids);
    }

    /** @return array{0: Builder, 1: Builder} vouchers exchanged for points, and vouchers collected */
    private function voucherQueries(): array
    {
        return [RewardRedemption::whereBetween('dateAdded', $this->moments()), RewardRedemption::whereBetween('claimedAt', $this->moments())];
    }

    /** @return array{0: Carbon, 1: Carbon} */
    private function moments(): array
    {
        return [Carbon::parse($this->from)->startOfDay(), Carbon::parse($this->to)->endOfDay()];
    }

    /** How each transaction was paid: [transactionID => "Card (Stripe)"]. */
    private function methods(Collection $bookings): Collection
    {
        return Payment::whereIn('transactionID', $bookings->pluck('transactionID')->filter()->unique()->values()->all())
            ->whereIn('status', ['Paid', 'Refunded', 'RefundDue'])->get()
            ->mapWithKeys(fn (Payment $p) => [$p->transactionID => $p->methodLabel()]);
    }

    /** One bar per day or month, including the empty ones. */
    private function chart(Collection $paid): array
    {
        $start = Carbon::parse($this->from);
        $end = Carbon::parse($this->to);
        $daily = $start->diffInDays($end) < self::DAILY_UP_TO;
        $rows = $paid->groupBy(fn (Booking $b) => substr($b->bookingDate, 0, $daily ? 10 : 7));

        $bars = [];
        for ($d = $daily ? $start->copy() : $start->copy()->startOfMonth(); $d->lte($end); $daily ? $d->addDay() : $d->addMonth()) {
            $group = $rows->get($d->format($daily ? 'Y-m-d' : 'Y-m'), collect());
            $bars[] = ['label' => $d->translatedFormat($daily ? 'j M' : 'M Y'), 'revenue' => self::sum($group), 'bookings' => $group->count()];
        }

        return ['by' => $daily ? 'day' : 'month', 'bars' => $bars];
    }

    /** Bookings and revenue per name, highest revenue first. */
    private static function group(Collection $paid, callable $name): array
    {
        return $paid->groupBy($name)
            ->map(fn (Collection $rows, string $key) => ['name' => $key, 'bookings' => $rows->count(), 'revenue' => self::sum($rows)])
            ->sortByDesc('revenue')->values()->all();
    }

    private static function sum(Collection $bookings): float
    {
        return round((float) $bookings->sum('totalAmount'), 2);
    }

    private static function slice(Collection $rows, ?int $page, int $perPage): Collection
    {
        return $page ? $rows->forPage($page, $perPage) : $rows;
    }
}
