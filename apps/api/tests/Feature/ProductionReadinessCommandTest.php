<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/**
 * SEG-11 & SEG-12: verifies production readiness check command for Google Drive/Meet,
 * SMTP mail, secret redaction, and test-mail delivery.
 */
class ProductionReadinessCommandTest extends TestCase
{
    public function test_readiness_command_reports_google_and_smtp_status_without_leaking_secrets(): void
    {
        config([
            'app.env' => 'production',
            'services.google.client_id' => 'test-client-id.apps.googleusercontent.com',
            'services.google.client_secret' => 'SUPER_SECRET_GOOGLE_VALUE',
            'services.google.redirect_uri' => 'https://api.sahabaplatform.com/api/v1/integrations/google/callback',
            'mail.default' => 'smtp',
            'mail.mailers.smtp.host' => 'smtp.postmarkapp.com',
            'mail.mailers.smtp.port' => 587,
            'mail.mailers.smtp.username' => 'smtp-user',
            'mail.mailers.smtp.password' => 'SUPER_SECRET_SMTP_PASS',
            'mail.from.address' => 'no-reply@sahabaplatform.com',
        ]);

        $exit = Artisan::call('lms:ops:readiness', ['--json' => true]);
        $this->assertSame(0, $exit);

        $output = Artisan::output();
        $this->assertStringNotContainsString('SUPER_SECRET_GOOGLE_VALUE', $output);
        $this->assertStringNotContainsString('SUPER_SECRET_SMTP_PASS', $output);

        $json = json_decode($output, true, 512, JSON_THROW_ON_ERROR);
        $this->assertTrue($json['checks']['google_oauth']['ready']);
        $this->assertTrue($json['checks']['google_oauth']['redirect_is_production_safe']);
        $this->assertTrue($json['checks']['smtp_mail']['ready']);
    }

    public function test_readiness_flags_localhost_google_redirect_in_production(): void
    {
        config([
            'app.env' => 'production',
            'services.google.client_id' => 'id',
            'services.google.client_secret' => 'secret',
            'services.google.redirect_uri' => 'http://localhost:8000/api/v1/integrations/google/callback',
            'mail.default' => 'log',
        ]);

        Artisan::call('lms:ops:readiness', ['--json' => true]);
        $json = json_decode(Artisan::output(), true, 512, JSON_THROW_ON_ERROR);

        $this->assertFalse($json['checks']['google_oauth']['ready']);
        $this->assertFalse($json['checks']['google_oauth']['redirect_is_production_safe']);
        $this->assertFalse($json['checks']['smtp_mail']['ready']);
    }

    public function test_readiness_can_send_smtp_verification_email(): void
    {
        Mail::fake();

        $exit = Artisan::call('lms:ops:readiness', [
            '--json' => true,
            '--send-test-mail' => 'owner@sahabaplatform.com',
        ]);
        $this->assertSame(0, $exit);

        $json = json_decode(Artisan::output(), true, 512, JSON_THROW_ON_ERROR);
        $this->assertTrue($json['test_mail']['sent']);
        $this->assertSame('owner@sahabaplatform.com', $json['test_mail']['to']);
    }
}
