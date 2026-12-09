<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Facility;
use App\Services\PricingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FacilityController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(Facility::orderBy('facilityID')->get());
    }

    public function price(Request $request, PricingService $pricing): JsonResponse
    {
        // GET /api/price?type=Badminton&date=2026-11-24&startHour=20  (startHour 8..25; 24 = 00:00 next day)
        $data = $request->validate([
            'type' => 'required|string',
            'date' => 'required|date_format:Y-m-d',
            'startHour' => 'required|integer|min:0|max:25',
        ]);

        $rate = $pricing->hourlyRate($data['type'], $data['date'], (int) $data['startHour']);

        return response()->json(['price' => $rate ?? 0]);
    }
}
