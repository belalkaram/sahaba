<?php

namespace App\Console\Commands;

use App\Domain\Identity\Services\AccountMailer;
use App\Jobs\SendNotificationEmail;
use Illuminate\Console\Command;
use Throwable;

/**
 * Sends one real email through the mailer this server is configured with and says what happened.
 * Run it on the server after editing the MAIL_* values: `php artisan lms:mail:test you@example.com`.
 * Prints the transport, host, port and sender only, never the username or password.
 */
class MailTest extends Command
{
    protected $signature = 'lms:mail:test {email : Address that receives the test message}';

    protected $description = 'Send a test email with the configured mailer and show the transport used';

    public function handle(): int
    {
        $mailer = (string) config('mail.default');
        $config = (array) config("mail.mailers.{$mailer}");
        $transport = (string) ($config['transport'] ?? $mailer);

        $this->line("  Mailer:    {$mailer} (transport: {$transport})");
        if ($transport === 'smtp') {
            $this->line(sprintf('  SMTP:      %s:%s, scheme %s', $config['host'] ?? '?', $config['port'] ?? '?', $config['scheme'] ?? '(default)'));
        }
        $this->line(sprintf('  From:      %s', config('mail.from.address')));

        if (in_array($transport, ['log', 'array'], true)) {
            $this->warn("The mailer is \"{$transport}\": nothing leaves this server, messages are only written to the log. Set MAIL_MAILER=smtp, then php artisan config:cache.");
        }

        try {
            SendNotificationEmail::dispatchSync(
                (string) $this->argument('email'),
                '',
                AccountMailer::PLATFORM,
                'رسالة تجربة',
                'لو وصلتك هذي الرسالة فمعناه إن إرسال الإيميل من المنصة يشتغل.',
            );
        } catch (Throwable $e) {
            $this->error('Sending failed: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->info('Handed to the mail server without an error. Check the inbox and the spam folder.');

        return self::SUCCESS;
    }
}
