<?php

namespace App\Domain\Identity\Services;

use App\Jobs\SendNotificationEmail;
use App\Models\KnownDevice;
use App\Models\Tenant;
use App\Models\TenantUser;
use Illuminate\Http\Request;

/**
 * Mails the account owner when a password sign-in comes from a device not seen before. The first device
 * ever seen is only remembered. An ordinary sign-in sends nothing, and a problem here never blocks it.
 */
class NewDeviceAlert
{
    public function __invoke(Request $request, TenantUser $user, Tenant $tenant): void
    {
        rescue(function () use ($request, $user, $tenant) {
            $agent = (string) $request->userAgent();
            $deviceId = trim((string) $request->input('device_id', ''));
            $hash = hash('sha256', $deviceId !== '' ? 'id:'.$deviceId : 'agent:'.$agent);

            $known = KnownDevice::where('user_id', $user->id)->where('device_hash', $hash)->first();
            if ($known) {
                $known->update(['last_seen_at' => now()]);

                return;
            }

            $hadOthers = KnownDevice::where('user_id', $user->id)->exists();
            KnownDevice::create(['user_id' => $user->id, 'device_hash' => $hash, 'last_seen_at' => now()]);
            if (! $hadOthers || ! $user->email || $user->type === 'support') {
                return;
            }

            // After the response: no queue worker needed, and the person does not wait on SMTP.
            defer(fn () => SendNotificationEmail::dispatchSync(
                $user->email,
                (string) $user->name,
                $tenant->name,
                'دخول من جهاز جديد',
                'انفتح حسابك من جهاز أول مرة نشوفه. لو هذا أنت، تجاهل الرسالة. لو مو أنت، غيّر كلمة المرور على طول.',
                actionLabel: 'غيّر كلمة المرور',
                actionUrl: config('platform.web_url').'/forgot-password?tenant='.urlencode($tenant->slug),
                details: [
                    ['الجهاز', $this->describe($agent)],
                    ['الوقت', now('Asia/Riyadh')->format('Y-m-d H:i').' (توقيت السعودية)'],
                ],
            ));
        });
    }

    private function describe(string $agent): string
    {
        $system = match (true) {
            str_contains($agent, 'Android') => 'Android',
            str_contains($agent, 'iPhone'), str_contains($agent, 'iPad') => 'iPhone / iPad',
            str_contains($agent, 'Windows') => 'Windows',
            str_contains($agent, 'Mac OS') => 'Mac',
            str_contains($agent, 'Linux') => 'Linux',
            default => 'جهاز غير معروف',
        };
        $browser = match (true) {
            str_contains($agent, 'Edg/') => 'Edge',
            str_contains($agent, 'OPR/') => 'Opera',
            str_contains($agent, 'Firefox/') => 'Firefox',
            str_contains($agent, 'Chrome/') => 'Chrome',
            str_contains($agent, 'Safari/') => 'Safari',
            default => null,
        };

        return $browser ? "{$browser} على {$system}" : $system;
    }
}
