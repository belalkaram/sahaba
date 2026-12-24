<?php

namespace App\Domain\Identity\Services;

use App\Domain\Communication\NotificationCatalog;
use App\Domain\Communication\NotificationService;
use App\Jobs\SendNotificationEmail;
use App\Models\PlatformSetting;
use App\Models\Tenant;
use App\Models\TenantSetting;
use App\Models\TenantUser;
use Closure;

/**
 * Tells the academy that somebody signed up: an in-app notification (shown as a wide pop-up) for whoever manages
 * students, and an email to the academy's main address. The platform's own main address, when set, gets a line without
 * the student's personal data. Runs inside the tenant context; a failure never fails the sign-up.
 */
class SignUpAlert
{
    public function __construct(private readonly NotificationService $notifications, private readonly RegistrationReviewScope $reviewers) {}

    /** A student asked to join and waits for a decision. */
    public function requested(Tenant $tenant, string $name, string $gradeLabel, string $reference): void
    {
        $this->alert($tenant, $name, 'سجّل ويبي يشترك عندك. راجع طلبه وقرّر.', '/teacher/registrations', 'راجع الطلب', 'طالب جديد يبي يشترك', [
            ['الطالب', $name],
            ['الصف', $gradeLabel],
            ['رقم الطلب', $reference],
        ], fn () => $this->notifications->usersWithPermission(RegistrationReviewScope::PERMISSION)
            ->filter(fn (TenantUser $user) => $this->reviewers->canReview($user))->values());
    }

    /** An adult learner opened an account directly (content creators). */
    public function joined(Tenant $tenant, string $name): void
    {
        $this->alert($tenant, $name, 'فتح حساب جديد عندك.', '/admin/users', 'شوف المشتركين', 'مشترك جديد سجّل عندك', [['المشترك', $name]],
            fn () => $this->notifications->usersWithPermission('students.create'));
    }

    /** Where the academy's mail goes: the main address it chose, otherwise its owners' addresses. */
    public function recipients(): array
    {
        $main = TenantSetting::getValue(TenantSetting::NOTIFICATION_EMAIL);

        return $main
            ? [$main]
            : $this->notifications->usersWithRole('owner')->pluck('email')->filter()->unique()->values()->all();
    }

    /** @param  list<array{0: string, 1: string}>  $details */
    private function alert(Tenant $tenant, string $name, string $text, string $path, string $actionLabel, string $title, array $details, Closure $who): void
    {
        rescue(function () use ($name, $text, $path, $who) {
            $this->notifications->send(
                NotificationCatalog::STUDENT_SIGNED_UP,
                $who(),
                ['student' => $name, 'text' => $text],
                $path,
            );
        });

        rescue(function () use ($tenant, $name, $text, $path, $actionLabel, $title, $details) {
            foreach ($this->recipients() as $email) {
                SendNotificationEmail::dispatch($email, $tenant->name, $tenant->name, $title, $name.' '.$text, actionLabel: $actionLabel, actionUrl: config('platform.web_url').$path, details: $details);
            }
        });

        rescue(function () use ($tenant) {
            if ($platformEmail = PlatformSetting::getValue(PlatformSetting::NOTIFICATION_EMAIL)) {
                SendNotificationEmail::dispatch($platformEmail, AccountMailer::PLATFORM, AccountMailer::PLATFORM, 'تسجيل طالب جديد', 'طالب جديد سجّل عند «'.$tenant->name.'».');
            }
        });
    }
}
