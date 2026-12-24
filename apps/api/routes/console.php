<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// R8: scheduled jobs (requires `php artisan schedule:work` or a cron entry; see infrastructure/RUNBOOK.md)
Schedule::command('lms:notify-scheduled')->hourly()->withoutOverlapping();
Schedule::command('lms:compute-analytics')->dailyAt('02:00')->withoutOverlapping();
Schedule::command('lms:refresh-platform-metrics')->hourly()->withoutOverlapping();
// ADR-009: platform Drive storage quotas and expired upload reservations.
Schedule::command('lms:refresh-drive-quotas')->everyFifteenMinutes()->withoutOverlapping();
// Safety net for the pgsql tenant clone template (normally refreshed after `migrate` / lms:migrate-tenants).
Schedule::command('tenants:refresh-template')->hourly()->withoutOverlapping();
// ADR-012 §5: platform plans (monthly invoices, past-due status).
Schedule::command('lms:platform-billing')->dailyAt('01:15')->withoutOverlapping();
// ADR-012 §7: instalments unpaid after their grace period suspend access.
Schedule::command('lms:instalments:enforce')->dailyAt('01:30')->withoutOverlapping();
// Class sessions past their end and grace period are completed, and who did not come is marked absent.
Schedule::command('lms:sessions:close-due')->everyFiveMinutes()->withoutOverlapping();
