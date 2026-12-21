<?php

namespace App\Console\Commands;

use App\Tenancy\TenantSubdomain;
use Illuminate\Console\Command;

/**
 * Lists the URLs and data stores this API is configured with and fails when any of them still points at a
 * development host (localhost / 127.0.0.1) or at a database that is not PostgreSQL. Run on the server after editing .env.
 * Prints hosts and drivers only - never credentials.
 */
class ProductionConfigCheck extends Command
{
    protected $signature = 'lms:config:check';

    protected $description = 'Fail when URLs point at localhost or a database is not PostgreSQL';

    public function handle(): int
    {
        $checks = [
            'APP_URL' => ['url', (string) config('app.url')],
            'WEB_APP_URL (Google return page)' => ['url', (string) config('services.google.connect_return_url')],
            'GOOGLE_REDIRECT_URI' => ['url', (string) config('services.google.redirect_uri')],
            'Tenant subdomain base' => ['host', TenantSubdomain::base()],
            'Control database driver' => ['driver', (string) config('database.connections.'.config('database.default').'.driver')],
            'Tenant database driver' => ['driver', (string) config('database.connections.tenant.driver')],
        ];

        $failed = 0;
        foreach ($checks as $label => [$kind, $value]) {
            $bad = $kind === 'driver' ? $value !== 'pgsql' : $this->isDevHost($kind === 'url' ? (string) parse_url($value, PHP_URL_HOST) : $value);
            $failed += $bad ? 1 : 0;
            $shown = $kind === 'url' ? preg_replace('#^(https?://[^/]+).*$#', '$1', $value) : $value;
            $this->line(sprintf('  [%s] %s: %s', $bad ? 'FAIL' : ' OK ', $label, $shown ?: '(empty)'));
        }

        if ($this->laravel->isProduction()) {
            $debugOff = config('app.debug') === false;
            $failed += $debugOff ? 0 : 1;
            $this->line(sprintf('  [%s] APP_DEBUG: %s', $debugOff ? ' OK ' : 'FAIL', $debugOff ? 'false' : 'true'));

            $corsOrigins = config('cors.allowed_origins', []);
            $corsSafe = ! in_array('*', $corsOrigins, true);
            $failed += $corsSafe ? 0 : 1;
            $this->line(sprintf('  [%s] CORS allowed_origins: %s', $corsSafe ? ' OK ' : 'FAIL', implode(', ', $corsOrigins) ?: '(patterns only)'));

            $this->warnAboutSlowStores();
        }

        // ADR-003: an open identity feature with no way to deliver the WhatsApp code locks everyone out of it.
        if (config('identity.enabled')) {
            $gatewayReady = config('identity.otp.driver') === 'http' && config('identity.otp.gateway_url') !== '' && config('identity.otp.gateway_token') !== '';
            $failed += $gatewayReady ? 0 : 1;
            $this->line(sprintf('  [%s] IDENTITY_ENABLED needs OTP_DRIVER=http with OTP_GATEWAY_URL and OTP_GATEWAY_TOKEN', $gatewayReady ? ' OK ' : 'FAIL'));
        }

        $failed += $this->checkMail();
        $this->warnPersistentConnectionsBehindPooler();

        if ($failed > 0) {
            $this->error("{$failed} setting(s) still point at a development host or a non-PostgreSQL database. Fix .env, then run php artisan config:cache.");

            return self::FAILURE;
        }

        $this->info('All URLs point at real hosts and both databases are PostgreSQL.');

        return self::SUCCESS;
    }

    /**
     * A log/array mailer, a localhost SMTP host or a scheme other than smtp/smtps means no email reaches anyone.
     * Fails while sign-up needs a mailed code (it would lock everyone out), otherwise only warns.
     *
     * @return int number of failures
     */
    private function checkMail(): int
    {
        $mailer = (string) config('mail.default');
        $config = (array) config("mail.mailers.{$mailer}");
        $transport = (string) ($config['transport'] ?? $mailer);
        $problem = match (true) {
            in_array($transport, ['log', 'array'], true) => "MAIL_MAILER={$mailer} delivers nothing (use smtp)",
            $transport === 'smtp' && $this->isDevHost((string) ($config['host'] ?? '')) => 'MAIL_HOST points at this machine',
            $transport === 'smtp' && ! in_array($config['scheme'] ?? null, [null, 'smtp', 'smtps'], true) => 'MAIL_SCHEME must be smtp or smtps',
            default => null,
        };

        $blocking = $problem !== null && (bool) config('platform.email_verification');
        if ($problem !== null && ! $blocking && ! $this->laravel->isProduction()) {
            return 0; // a development machine is allowed to log its mail
        }

        $this->line(sprintf('  [%s] Mail: %s%s', $problem === null ? ' OK ' : ($blocking ? 'FAIL' : 'WARN'), $mailer, $problem ? " - {$problem}" : ''));

        return $blocking ? 1 : 0;
    }

    /**
     * PERF-02: a database/file cache or limiter store and a database/sync queue work, but cost every request
     * extra queries (the limiter runs on all API calls) or run jobs inside the request. That is slow, not
     * unsafe, so these only WARN and never change the exit code.
     */
    private function warnAboutSlowStores(): void
    {
        $cacheStore = (string) config('cache.default');
        $stores = [
            'CACHE_STORE' => $cacheStore,
            'CACHE_LIMITER_STORE (rate limiter)' => (string) (config('cache.limiter') ?: $cacheStore),
        ];
        foreach ($stores as $label => $store) {
            $driver = (string) config("cache.stores.{$store}.driver", $store);
            $slow = in_array($driver, ['database', 'file'], true);
            $this->line(sprintf('  [%s] %s: %s%s', $slow ? 'WARN' : ' OK ', $label, $store, $slow ? ' (use redis)' : ''));
        }

        $queue = (string) config('queue.default');
        $queueDriver = (string) config("queue.connections.{$queue}.driver", $queue);
        $slowQueue = in_array($queueDriver, ['database', 'sync'], true);
        $this->line(sprintf('  [%s] QUEUE_CONNECTION: %s%s', $slowQueue ? 'WARN' : ' OK ', $queue, $slowQueue ? ' (use redis)' : ''));
    }

    /**
     * PERF-09: DB_PERSISTENT keeps a session per php-fpm worker. Behind a transaction-mode pooler (Neon `-pooler`,
     * pgbouncer on 6432) that session is not ours between statements, so search_path and the reset cannot be relied
     * on. Warning only (never fails the check): the host name is a heuristic.
     */
    private function warnPersistentConnectionsBehindPooler(): void
    {
        foreach ([config('database.default'), 'tenant'] as $name) {
            $connection = (array) config("database.connections.{$name}");
            if (empty($connection['options'][\PDO::ATTR_PERSISTENT])) {
                continue;
            }

            $url = (string) ($connection['url'] ?? '');
            $host = strtolower((string) ($url !== '' ? parse_url($url, PHP_URL_HOST) : ($connection['host'] ?? '')));
            $port = (string) ($url !== '' ? parse_url($url, PHP_URL_PORT) : ($connection['port'] ?? ''));
            $pooled = str_contains($host, '-pooler') || $port === '6432';

            $this->line(sprintf(
                '  [%s] DB_PERSISTENT=true on %s connection: %s%s',
                $pooled ? 'WARN' : ' OK ',
                $name,
                $host ?: '(empty)',
                $pooled ? ' looks like a pooled endpoint - use the direct endpoint or set DB_PERSISTENT=false' : '',
            ));
        }
    }

    private function isDevHost(string $host): bool
    {
        $host = strtolower(trim($host, '[]'));

        return $host === '' || $host === 'localhost' || str_ends_with($host, '.localhost')
            || $host === '::1' || str_starts_with($host, '127.') || $host === '0.0.0.0';
    }
}
