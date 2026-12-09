<?php

namespace Database\Seeders;

use App\Models\Reward;
use Illuminate\Database\Seeder;

/**
 * Starter reward catalog. Safe to re-run: matches on rewardName and updates in place.
 * Run with: php artisan db:seed --class=RewardCatalogSeeder
 */
class RewardCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $catalog = [
            // Food & Beverage (collect at the café / counter)
            ['Mineral Water (500ml)', 'Chilled mineral water.', 'Food & Beverage', 30, 14, null],
            ['Isotonic Drink', 'Any isotonic drink from the chiller.', 'Food & Beverage', 60, 14, null],
            ['Iced Milo', 'Freshly made iced Milo.', 'Food & Beverage', 80, 14, null],
            ['Coffee (Hot or Iced)', 'One regular coffee, hot or iced.', 'Food & Beverage', 100, 14, null],
            ['Chicken Sandwich', 'Grilled chicken sandwich.', 'Food & Beverage', 150, 14, null],
            ['Sandwich + Drink Combo', 'Any sandwich with an isotonic drink.', 'Food & Beverage', 200, 14, null],

            // Equipment rental (one session)
            ['Badminton Racket Rental', 'One racket for one session.', 'Equipment', 120, 30, null],
            ['Futsal Ball Rental', 'One match ball for one session.', 'Equipment', 120, 30, null],
            ['Pickleball Paddle Rental', 'One paddle for one session.', 'Equipment', 120, 30, null],
            ['Shuttlecock Tube (6 pcs)', 'A new tube of feather shuttlecocks.', 'Equipment', 250, 30, null],

            // Merchandise (while stocks last)
            ['FINZ Sports Towel', 'Microfibre sports towel.', 'Merchandise', 600, 60, 50],
            ['FINZ Sports Water Bottle', '750ml insulated bottle.', 'Merchandise', 800, 60, 50],
            ['FINZ Sports Jersey', 'Official FINZ Sports jersey, any size.', 'Merchandise', 2000, 60, 20],

            // Court time (staff will book the slot for you at the counter)
            ['Free 1-Hour Badminton Court', 'One hour on any badminton court, subject to availability.', 'Court', 500, 60, null],
            ['Free 1-Hour Pickleball Court', 'One hour on any pickleball court, subject to availability.', 'Court', 700, 60, null],
        ];

        foreach ($catalog as [$name, $description, $category, $points, $validDays, $stock]) {
            Reward::updateOrCreate(
                ['rewardName' => $name],
                compact('description', 'category', 'validDays', 'stock') + ['pointsCost' => $points, 'isActive' => true],
            );
        }
    }
}
