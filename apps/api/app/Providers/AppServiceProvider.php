<?php

namespace App\Providers;

use App\Domain\Communication\Channels\MessagingChannel;
use App\Domain\Communication\Channels\MessagingManager;
use App\Domain\Identity\Otp\HttpOtpSender;
use App\Domain\Identity\Otp\LogOtpSender;
use App\Domain\Identity\Otp\OtpSender;
use App\Domain\Identity\Services\ParentPortalLogin;
use App\Support\Database\SessionResettingPostgresConnector;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Console\Events\CommandFinished;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Throwable;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(TenantContext::class, function () {
            return new TenantContext;
        });

        $this->app->singleton(TenantDatabaseManager::class, function () {
            return new TenantDatabaseManager;
        });

        // PERF-09: a reused persistent session is reset before search_path is set (see the class).
        $this->app->bind('db.connector.pgsql', SessionResettingPostgresConnector::class);

        // ADR-003: the WhatsApp OTP gateway is whatever OTP_DRIVER names; `http` stays empty until the owner connects a service.
        $this->app->bind(OtpSender::class, function () {
            return config('identity.otp.driver') === 'http'
                ? new HttpOtpSender((string) config('identity.otp.gateway_url'), (string) config('identity.otp.gateway_token'))
                : new LogOtpSender;
        });

        $this->app->bind(MessagingChannel::class, function ($app) {
            return $app->make(MessagingManager::class)->channel();
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if ($this->app->isProduction()) {
            URL::forceScheme('https');
        }

        $this->refreshTenantTemplateAfterMigrate();

        // This runs before authentication, so `user()` is null here. Authenticated traffic is
        // limited per token: one IP-wide bucket would throttle a whole school behind one NAT,
        // and a single dashboard load issues many requests.
        RateLimiter::for('api', function (Request $request) {
            $token = $request->bearerToken();

            return $token
                ? Limit::perMinute((int) config('platform.api_rate_limit.per_token', 300))->by('token:'.hash('sha256', $token))
                : Limit::perMinute((int) config('platform.api_rate_limit.per_ip', 60))->by('ip:'.$request->ip());
        });

        // ADR-003: codes per phone and per IP, on top of the per-code attempt limit.
        RateLimiter::for('identity-otp', function (Request $request) {
            $phone = strtolower(trim((string) $request->input('phone')));

            return [
                Limit::perMinute(5)->by('identity-phone:'.($phone !== '' ? $phone : $request->ip())),
                Limit::perMinute(20)->by('identity-ip:'.$request->ip()),
            ];
        });

        // Guessing is already capped per code (max_attempts); this only stops a flood.
        RateLimiter::for('identity-verify', function (Request $request) {
            $phone = strtolower(trim((string) $request->input('phone')));

            return [
                Limit::perMinute(20)->by('identity-verify-phone:'.($phone !== '' ? $phone : $request->ip())),
                Limit::perMinute(60)->by('identity-verify-ip:'.$request->ip()),
            ];
        });

        // Sign-up email codes: a few per address and per IP, so the form cannot be used to flood a mailbox.
        RateLimiter::for('email-code', function (Request $request) {
            $email = strtolower(trim((string) $request->input('email')));
            $key = $email !== '' ? $email : $request->ip();

            return [
                Limit::perMinute(10)->by('email-code:'.$key),
                Limit::perHour(30)->by('email-code-hour:'.$key),
                Limit::perMinute((int) config('platform.auth_rate_limit.per_ip', 30))->by('email-code-ip:'.$request->ip()),
            ];
        });

        // ADR-013: no password behind this sign-in, so guessing is capped from both sides, per academy, and per IP.
        RateLimiter::for('parent-portal', function (Request $request) {
            $academy = (string) app(TenantContext::class)->getTenant()?->id;
            $key = fn (string $field) => $academy.':'.ParentPortalLogin::limiterKey(is_string($value = $request->input($field)) ? $value : '');

            return [
                Limit::perMinute(5)->by('parent-portal:'.$key('parent_phone')),
                Limit::perHour(20)->by('parent-portal-hour:'.$key('parent_phone')),
                Limit::perHour(20)->by('parent-portal-child:'.$key('child_identifier')),
                Limit::perMinute((int) config('platform.auth_rate_limit.per_ip', 30))->by('parent-portal-ip:'.$request->ip()),
            ];
        });

        RateLimiter::for('auth', function (Request $request) {
            $identity = $request->input('email') ?: $request->input('identifier') ?: $request->input('coupon_code') ?: $request->input('phone');
            $identityKey = is_string($identity) && trim($identity) !== ''
                ? strtolower(trim($identity))
                : $request->ip();

            return [
                Limit::perMinute((int) config('platform.auth_rate_limit.per_identity', 10))->by('identity:'.$identityKey),
                Limit::perMinute((int) config('platform.auth_rate_limit.per_ip', 30))->by('ip:'.$request->ip()),
            ];
        });
    }

    /**
     * Keep the tenant template schema in step with the tenant migrations automatically: after the
     * control-plane `php artisan migrate` (what every deploy runs) the template is brought up to date, so
     * the cost is paid at deploy time and never during a school registration.
     */
    protected function refreshTenantTemplateAfterMigrate(): void
    {
        Event::listen(function (CommandFinished $event) {
            // Only the plain control-plane migrate; the tenant/template migrations run with --database=tenant.
            if ($event->command !== 'migrate' || $event->exitCode !== 0 || $event->input->getParameterOption('--database')) {
                return;
            }

            try {
                $applied = app(TenantDatabaseManager::class)->refreshTemplate();
                if ($applied > 0) {
                    $event->output->writeln("<info>Tenant template updated ({$applied} migration(s)).</info>");
                }
            } catch (Throwable $e) {
                // Never fail a deploy over this: registration falls back to building it on demand.
                Log::warning('Tenant template refresh after migrate failed: '.$e->getMessage());
            }
        });
    }
}
