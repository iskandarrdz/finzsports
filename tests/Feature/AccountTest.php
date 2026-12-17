<?php

namespace Tests\Feature;

use App\Mail\ResetPasswordMail;
use App\Models\Reward;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AccountTest extends TestCase
{
    private User $aina;

    protected function setUp(): void
    {
        parent::setUp();

        DB::connection('mongodb')->getDatabase()->drop();
        Artisan::call('migrate', ['--force' => true]);
        Mail::fake();
        $this->aina = User::create(['username' => 'aina', 'userFullName' => 'Aina', 'userEmail' => 'aina@example.test', 'password' => 'old-secret']);
    }

    /** The link in the email, as [token, email]. */
    private function requestLink(string $email = 'AINA@example.test'): array
    {
        $this->postJson('/api/forgot-password', ['email' => $email])->assertOk();
        $link = null;
        Mail::assertQueued(ResetPasswordMail::class, function ($mail) use (&$link) {
            $mail->assertSeeInHtml('Choose a new password');
            $link = $mail->content()->with['url'];

            return $mail->hasTo('aina@example.test');
        });
        parse_str(parse_url($link, PHP_URL_QUERY), $query);

        return $query;
    }

    private function reset(array $link, string $password = 'new-secret')
    {
        return $this->postJson('/api/reset-password', $link + ['password' => $password, 'password_confirmation' => $password]);
    }

    public function test_a_member_can_reset_a_forgotten_password(): void
    {
        $this->aina->createToken('old phone');
        $link = $this->requestLink();

        $this->reset($link)->assertOk();
        $this->postJson('/api/login', ['login' => 'aina', 'password' => 'old-secret'])->assertUnauthorized();
        $this->assertSame(0, $this->aina->tokens()->count()); // signed out everywhere
        $this->postJson('/api/login', ['login' => 'aina', 'password' => 'new-secret'])->assertOk();

        $this->reset($link, 'third-secret')->assertStatus(422); // one use only
    }

    public function test_bad_or_expired_links_are_refused(): void
    {
        $link = $this->requestLink();
        $this->reset(['token' => 'wrong'] + $link)->assertStatus(422);
        $this->travel(61)->minutes();
        $this->reset($link)->assertStatus(422);
    }

    public function test_unknown_emails_get_the_same_answer_and_repeats_send_one_email(): void
    {
        $known = $this->postJson('/api/forgot-password', ['email' => 'aina@example.test'])->json();
        $this->postJson('/api/forgot-password', ['email' => 'aina@example.test'])->assertOk();
        $this->assertSame($known, $this->postJson('/api/forgot-password', ['email' => 'nobody@example.test'])->assertOk()->json());
        Mail::assertQueuedCount(1);
    }

    public function test_a_login_ends_after_being_unused_but_not_while_in_use(): void
    {
        $me = function () {
            $this->app['auth']->forgetGuards(); // each request signs in again, as in production

            return $this->getJson('/api/me');
        };
        $this->withToken($this->aina->createToken('web')->plainTextToken);

        foreach ([40, 40, 40] as $minutes) { // long enough to pay on Stripe and come back
            $this->travel($minutes)->minutes();
            $me()->assertOk();
        }
        $this->travel(46)->minutes();
        $me()->assertUnauthorized();

        $this->withToken($this->aina->createToken('never used')->plainTextToken);
        $this->travel(46)->minutes();
        $me()->assertUnauthorized();
    }

    public function test_claiming_a_reward_gives_a_voucher_and_takes_the_points(): void
    {
        $this->aina->forceFill(['rewardPoints' => 100])->save();
        $reward = Reward::create(['rewardName' => 'Free drink', 'pointsCost' => 60, 'stock' => 5, 'validDays' => 30, 'isActive' => true]);

        $this->withToken($this->aina->createToken('test')->plainTextToken);
        $this->postJson("/api/rewards/{$reward->rewardID}/claim")->assertCreated()->assertJsonPath('currentPoints', 40);
        $this->assertSame(4, $reward->fresh()->stock);
        $this->postJson("/api/rewards/{$reward->rewardID}/claim")->assertStatus(422);
    }
}
