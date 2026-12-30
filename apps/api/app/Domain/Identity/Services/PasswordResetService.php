<?php

namespace App\Domain\Identity\Services;

use App\Jobs\SendNotificationEmail;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use App\Support\OneTimeCode;
use Illuminate\Support\Facades\DB;

/**
 * Forgot password, inside one academy: a code mailed to the account's address, then a new password.
 * The request answers the same whether the address has an account or not.
 */
class PasswordResetService
{
    public function __construct(private readonly OneTimeCode $codes, private readonly SessionRevoker $sessions) {}

    public function request(Tenant $tenant, string $email): void
    {
        $user = $this->account($email);
        if (! $user) {
            return;
        }

        $code = $this->codes->issue($this->subject($tenant, $user));
        if ($code === null) {
            return;
        }

        // After the response: no queue worker needed, and the person does not wait on SMTP.
        defer(fn () => SendNotificationEmail::dispatchSync(
            $user->email,
            (string) $user->name,
            $tenant->name,
            'رمز تغيير كلمة المرور',
            'اكتب هذا الرمز في صفحة «نسيت كلمة المرور». الرمز صالح لمدة '.OneTimeCode::TTL_MINUTES.' دقايق. لو ما طلبت تغيير كلمة المرور، تجاهل الرسالة وحسابك مثل ما هو.',
            code: $code,
        ));
    }

    /** Sets the new password and signs every device out. False for a wrong or expired code. */
    public function reset(Tenant $tenant, string $email, string $code, string $password): bool
    {
        $user = $this->account($email);
        if (! $user || ! $this->codes->redeem($this->subject($tenant, $user), $code)) {
            return false;
        }

        DB::connection('tenant')->transaction(function () use ($user) {
            $this->sessions->revokeFor($user);
        });
        $user->update(['password' => $password]);

        AuditLogger::log(
            action: 'user.password_reset_by_email',
            tenantId: $tenant->id,
            entityType: 'TenantUser',
            entityId: $user->id,
            payload: ['user_id' => $user->id],
            actorId: $user->id,
            actorType: 'tenant_user'
        );

        rescue(function () use ($user, $tenant) {
            // After the response: no queue worker needed, and the person does not wait on SMTP.
            defer(fn () => SendNotificationEmail::dispatchSync(
                $user->email,
                (string) $user->name,
                $tenant->name,
                'تغيّرت كلمة المرور',
                'تغيّرت كلمة مرور حسابك الحين، وطلّعنا الحساب من كل الأجهزة. لو مو أنت اللي غيّرتها، كلّم إدارة '.$tenant->name.' على طول.',
            ));
        });

        return true;
    }

    private function account(string $email): ?TenantUser
    {
        $user = TenantUser::whereRaw('lower(email) = ?', [strtolower(trim($email))])->first();

        return $user && $user->isActive() && $user->type !== 'support' ? $user : null;
    }

    private function subject(Tenant $tenant, TenantUser $user): string
    {
        return 'password:'.$tenant->id.':'.$user->id;
    }
}
