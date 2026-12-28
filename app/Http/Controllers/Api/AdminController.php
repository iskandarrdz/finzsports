<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Facility;
use App\Models\GameMatch;
use App\Models\RewardRedemption;
use App\Models\User;
use App\Services\BookingService;
use App\Services\PaymentService;
use App\Services\ReceiptService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Staff portal data (userRole = Admin). Everything is read from the MongoDB database. */
class AdminController extends Controller
{
    /** GET /api/admin/overview */
    public function overview(): JsonResponse
    {
        PaymentService::releaseExpiredHolds();

        $thisMonth = now()->startOfMonth();
        $lastMonth = now()->startOfMonth()->subMonth();
        $paid = fn () => Booking::realMoney()->where('paymentStatus', 'Paid')->where('bookingStatus', '!=', 'Cancelled');
        $inMonth = fn (Builder $q, Carbon $m) => $q->whereBetween('bookingDate', [$m->toDateString(), $m->copy()->endOfMonth()->toDateString()]);

        $monthly = collect(range(5, 0))->map(function (int $ago) use ($paid, $inMonth) {
            $m = now()->startOfMonth()->subMonths($ago);
            $q = $inMonth($paid(), $m);

            return ['month' => $m->translatedFormat('M'), 'revenue' => round((float) (clone $q)->sum('totalAmount'), 2), 'bookings' => $q->count()];
        });

        $bySport = $paid()->with('facility')->get(['bookingID', 'facilityID', 'totalAmount'])
            ->filter(fn (Booking $b) => $b->facility !== null)
            ->groupBy(fn (Booking $b) => BookingService::sportOf($b->facility->facilityType))
            ->map(fn ($rows, $sport) => ['sport' => $sport, 'bookings' => $rows->count(), 'revenue' => round((float) $rows->sum('totalAmount'), 2)])
            ->values();

        $today = BookingService::earliestDate(); // current operating day (until 02:00 it's still yesterday's session)
        $schedule = Booking::with(['facility', 'user', 'match.courts'])
            ->where('bookingDate', $today)->where('bookingStatus', '!=', 'Cancelled')
            ->orderBy('startTime')->get()
            ->map(fn (Booking $b) => self::presentBooking($b));

        // Matches whose paid court session hasn't ended yet
        $activeMatches = MatchController::baseQuery(MatchController::recentDate())->where('matchStatus', '!=', 'Cancelled')->get()
            ->filter(fn (GameMatch $m) => $m->booking && BookingService::endsAt($m->booking)->greaterThan(now()))
            ->count();

        return response()->json([
            'success' => true,
            'stats' => [
                'members' => User::where('userRole', '!=', 'Admin')->count(),
                'newMembers' => User::where('userRole', '!=', 'Admin')->where('dateAdded', '>=', $thisMonth)->count(),
                'bookingsThisMonth' => $inMonth($paid(), $thisMonth)->count(),
                'bookingsLastMonth' => $inMonth($paid(), $lastMonth)->count(),
                'revenueThisMonth' => round((float) $inMonth($paid(), $thisMonth)->sum('totalAmount'), 2),
                'revenueLastMonth' => round((float) $inMonth($paid(), $lastMonth)->sum('totalAmount'), 2),
                'revenueTotal' => round((float) $paid()->sum('totalAmount'), 2),
                'pendingPayments' => Booking::where('paymentStatus', 'Pending')->where('bookingStatus', '!=', 'Cancelled')->count(),
                'activeMatches' => $activeMatches,
                'vouchersToCollect' => RewardRedemption::where('status', '!=', 'Claimed')->where('expiresAt', '>', now())->count(),
                'courts' => Facility::count(),
                'courtsMaintenance' => Facility::where('status', 'Maintenance')->count(),
            ],
            'monthly' => $monthly,
            'bySport' => $bySport,
            'today' => ['date' => Carbon::parse($today)->translatedFormat('D, M d'), 'bookings' => $schedule],
            'recent' => Booking::with(['facility', 'user', 'match.courts'])->orderByDesc('dateAdded')->limit(6)->get()
                ->map(fn (Booking $b) => self::presentBooking($b)),
        ]);
    }

    /** GET /api/admin/users?q=&role= */
    public function users(Request $request): JsonResponse
    {
        // Paid bookings per member: count + amount spent
        $paidByUser = Booking::where('paymentStatus', 'Paid')->get(['userID', 'totalAmount'])->groupBy('userID');

        $users = User::query()
            ->when($request->query('q'), fn ($q, $s) => $q->where(fn ($w) => $w
                ->where('userFullName', 'like', "%$s%")->orWhere('username', 'like', "%$s%")
                ->orWhere('userEmail', 'like', "%$s%")->orWhere('userPhone', 'like', "%$s%")))
            ->when(in_array($request->query('role'), ['User', 'Admin'], true), fn ($q) => $q->where('userRole', $request->query('role')))
            ->orderByDesc('dateAdded')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->userID,
                'ref' => 'USR-'.str_pad($u->userID, 3, '0', STR_PAD_LEFT),
                'name' => $u->userFullName,
                'username' => $u->username,
                'email' => $u->userEmail,
                'phone' => $u->userPhone,
                'unit' => $u->residentUnit,
                'role' => $u->userRole ?: 'User',
                'points' => (int) $u->rewardPoints,
                'bookings' => $paidByUser->get($u->userID)?->count() ?? 0,
                'spent' => round((float) ($paidByUser->get($u->userID)?->sum('totalAmount') ?? 0), 2),
                'joined' => Carbon::parse($u->dateAdded)->translatedFormat('M d, Y'),
            ]);

        return response()->json(['success' => true, 'users' => $users]);
    }

    /** PUT /api/admin/users/{id}/role  {role: User|Admin} */
    public function updateRole(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['role' => ['required', Rule::in(['User', 'Admin'])]]);
        if ($id === $request->user()->userID) {
            return response()->json(['success' => false, 'message' => __('You cannot change your own role.')], 422);
        }

        $user = User::findOrFail($id);
        $user->forceFill(['userRole' => $data['role']])->save();

        return response()->json(['success' => true, 'message' => $data['role'] === 'Admin' ? __(':name is now staff (Admin).', ['name' => $user->userFullName]) : __(':name is now a member.', ['name' => $user->userFullName])]);
    }

    /** GET /api/admin/bookings?q=&status=&when=today|upcoming|past|all */
    public function bookings(Request $request): JsonResponse
    {
        PaymentService::releaseExpiredHolds();
        $today = BookingService::earliestDate();

        $query = Booking::with(['facility', 'user', 'match.courts'])
            ->when($request->query('q'), fn ($q, $s) => $q->where(fn ($w) => $w
                ->where('transactionID', 'like', "%$s%")
                ->orWhere('bookingID', (int) (ltrim(preg_replace('/\D/', '', $s), '0') ?: -1))
                ->orWhere('guestName', 'like', "%$s%")->orWhere('guestPhone', 'like', "%$s%")
                ->orWhereIn('userID', User::where('userFullName', 'like', "%$s%")->orWhere('username', 'like', "%$s%")->pluck('userID')->all())
                ->orWhereIn('facilityID', Facility::withTrashed()->where('facilityName', 'like', "%$s%")->pluck('facilityID')->all())))
            ->when(in_array($request->query('status'), ['Confirmed', 'Pending', 'Cancelled'], true), fn ($q) => $q->where('bookingStatus', $request->query('status')))
            ->when($request->query('status') === 'Refunded', fn ($q) => $q->where('paymentStatus', 'Refunded'));

        match ($request->query('when', 'all')) {
            'today' => $query->where('bookingDate', $today)->orderBy('startTime'),
            'upcoming' => $query->where('bookingDate', '>=', $today)->orderBy('bookingDate')->orderBy('startTime'),
            'past' => $query->where('bookingDate', '<', $today)->orderByDesc('bookingDate')->orderByDesc('startTime'),
            default => $query->orderByDesc('bookingDate')->orderByDesc('startTime'),
        };

        $total = (clone $query)->count();
        $paid = (clone $query)->realMoney()->where('paymentStatus', 'Paid')->where('bookingStatus', '!=', 'Cancelled')->sum('totalAmount'); // of all of them, not just the ones listed
        $bookings = $query->limit(200)->get()->map(fn (Booking $b) => self::presentBooking($b));

        return response()->json(['success' => true, 'total' => $total, 'paid' => round((float) $paid, 2), 'bookings' => $bookings]);
    }

    /** One booking row for the staff portal (also used by AdminBookingController). */
    public static function presentBooking(Booking $b): array
    {
        $ends = BookingService::endsAt($b);
        $contact = $b->contact(); // the member, or the walk-in guest's details

        return [
            'id' => $b->bookingID,
            'ref' => 'BKG-'.str_pad($b->bookingID, 4, '0', STR_PAD_LEFT),
            'txnID' => $b->transactionID,
            'member' => $contact?->userFullName,
            'isGuest' => $b->isGuest(),
            'username' => $contact?->username,
            'facility' => $b->facility?->facilityName,
            'sport' => BookingService::sportOf($b->facility?->facilityType ?? ''),
            'date' => Carbon::parse($b->bookingDate)->translatedFormat('M d, Y'),
            'time' => BookingService::displayTime($b->startTime).' – '.BookingService::displayTime($b->endTime),
            'amount' => round((float) $b->totalAmount, 2),
            'paymentStatus' => $b->paymentStatus,
            'bookingStatus' => $b->bookingStatus,
            'isMatch' => $b->match !== null,
            'matchTitle' => $b->match?->matchTitle,
            'matchHasOtherCourts' => $b->match !== null && $b->match->courts->contains(fn (Booking $c) => $c->bookingID !== $b->bookingID && $c->bookingStatus === 'Confirmed'),
            'createdAt' => Carbon::parse($b->dateAdded)->translatedFormat('M d, H:i'),
            'isoDate' => $b->bookingDate,
            'email' => $contact?->userEmail,
            'phone' => $contact?->userPhone,
            'source' => $b->source === 'Counter' ? 'Counter' : 'Online',
            'checkedInAt' => $b->checkedInAt?->format('H:i'),
            'cancelReason' => $b->cancelReason,
            'cancelledAt' => $b->cancelledAt?->translatedFormat('M d, H:i'),
            // what staff can do with it right now
            'hasReceipt' => $b->transactionID && in_array($b->paymentStatus, ReceiptService::RECEIPT_STATUSES, true),
            'canCancel' => $b->bookingStatus === 'Confirmed' && $ends->greaterThan(now()),
            'canCheckIn' => $b->bookingStatus === 'Confirmed' && $b->paymentStatus === 'Paid' && ! $b->checkedInAt
                && now()->between(BookingService::startsAt($b)->subHour(), $ends),
        ];
    }
}
