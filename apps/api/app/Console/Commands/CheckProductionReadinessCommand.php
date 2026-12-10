<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Throwable;

/**
 * SEG-11 & SEG-12: verifies Google Drive/Meet OAuth config, SMTP mail config,
 * PostgreSQL connectivity, queue/storage drivers, and production safety flags.
 * Never prints secrets (AGENTS.md §7).
 */
class CheckProductionReadinessCommand extends Command
{
    protected $signature = 'lms:ops:readiness
        {--json : Output readiness report as JSON}
        {--send-test-mail= : Send a verification email to this address using the configured mailer}';

    protected $description = 'Check Google Drive/Meet (SEG-11) and SMTP/Ops (SEG-12) production readiness';

    public function handle(): int
    {
        $env = (string) config('app.env', 'production');
        $appUrl = rtrim((string) config('app.url', ''), '/');
        $webUrl = rtrim((string) config('services.google.connect_return_url', ''), '/');
        $redirectUri = (string) config('services.google.redirect_uri', '');
        $googleConfigured = filled(config('services.google.client_id')) && filled(config('services.google.client_secret'));
        $redirectIsLocal = str_contains($redirectUri, 'localhost') || str_contains($redirectUri, '127.0.0.1') || str_contains($redirectUri, 'yourdomain.com');

        $mailer = (string) config('mail.default', 'log');
        $smtpHost = (string) config('mail.mailers.smtp.host', '');
        $smtpConfigured = $mailer === 'smtp'
            && filled($smtpHost)
            && ! in_array($smtpHost, ['127.0.0.1', 'localhost'], true)
            && filled(config('mail.from.address'));

        $dbDriver = (string) config('database.default', '');
        $dbOk = false;
        try {
            DB::connection()->getPdo();
            $dbOk = true;
        } catch (Throwable) {
            $dbOk = false;
        }

        $disk = (string) config('filesystems.default', 'local');
        $queue = (string) config('queue.default', 'sync');

        $checks = [
            'google_oauth' => [
                'ready' => $googleConfigured && ! ($env === 'production' && $redirectIsLocal),
                'client_id_set' => filled(config('services.google.client_id')),
                'client_secret_set' => filled(config('services.google.client_secret')),
                'redirect_uri' => $redirectUri,
                'redirect_is_production_safe' => ! $redirectIsLocal,
                'scopes' => config('services.google.scopes', []),
                'return_url' => $webUrl,
            ],
            'smtp_mail' => [
                'ready' => $smtpConfigured,
                'mailer' => $mailer,
                'host' => $mailer === 'smtp' ? $smtpHost : null,
                'port' => $mailer === 'smtp' ? config('mail.mailers.smtp.port') : null,
                'username_set' => filled(config('mail.mailers.smtp.username')),
                'password_set' => filled(config('mail.mailers.smtp.password')),
                'from_address' => config('mail.from.address'),
            ],
            'database' => [
                'ready' => $dbOk && $dbDriver === 'pgsql',
                'driver' => $dbDriver,
                'connected' => $dbOk,
            ],
            'operations' => [
                'environment' => $env,
                'app_url' => $appUrl,
                'debug_disabled' => ! (bool) config('app.debug'),
                'queue_connection' => $queue,
                'filesystem_disk' => $disk,
            ],
        ];

        $testMailResult = null;
        if ($to = $this->option('send-test-mail')) {
            if (! filter_var($to, FILTER_VALIDATE_EMAIL)) {
                $this->error('Invalid email address for --send-test-mail.');

                return self::FAILURE;
            }
            try {
                Mail::raw(
                    'Sahaba LMS SMTP verification message — mail delivery is configured and working.',
                    static function ($message) use ($to): void {
                        $message->to($to)->subject('Sahaba LMS — SMTP Readiness Check');
                    }
                );
                $testMailResult = ['sent' => true, 'to' => $to, 'mailer' => $mailer];
            } catch (Throwable $e) {
                $testMailResult = ['sent' => false, 'to' => $to, 'mailer' => $mailer, 'error' => $e->getMessage()];
            }
        }

        $report = [
            'checks' => $checks,
            'test_mail' => $testMailResult,
        ];

        if ($this->option('json')) {
            $this->line((string) json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        } else {
            $this->info('Sahaba Production Readiness Check (SEG-11 / SEG-12)');
            $this->line('Google Drive/Meet OAuth: '.($checks['google_oauth']['ready'] ? 'READY' : 'WAITING_CREDENTIALS'));
            $this->line('  Redirect URI: '.$redirectUri);
            $this->line('SMTP Mail: '.($checks['smtp_mail']['ready'] ? 'READY' : 'WAITING_CREDENTIALS')." (mailer={$mailer})");
            $this->line('Database (pgsql): '.($checks['database']['ready'] ? 'OK' : 'CHECK')." (driver={$dbDriver})");
            $this->line("Queue: {$queue} | Filesystem: {$disk} | Debug: ".($checks['operations']['debug_disabled'] ? 'OFF' : 'ON'));
            if ($testMailResult) {
                $this->line('Test Mail: '.($testMailResult['sent'] ? "SENT to {$testMailResult['to']}" : "FAILED ({$testMailResult['error']})"));
            }
        }

        if ($testMailResult && ! $testMailResult['sent']) {
            return self::FAILURE;
        }

        return self::SUCCESS;
    }
}
