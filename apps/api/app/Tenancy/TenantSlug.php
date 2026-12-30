<?php

namespace App\Tenancy;

use App\Models\OrganizationApplication;
use App\Models\Tenant;
use Illuminate\Validation\ValidationException;

/**
 * The one rule for account codes (slugs). The code is part of a host name and is what people type on the
 * sign-in page, so a code accepted at creation must always be one the sign-in page accepts too.
 */
final class TenantSlug
{
    public const PATTERN = '/^[a-z0-9][a-z0-9-]*[a-z0-9]$/';

    public const FORMAT_MESSAGE = 'كود الحساب يتكون من حروف إنجليزية صغيرة وأرقام وشرطة (-) في الوسط فقط، بدون مسافات.';

    public const RESERVED = [
        'admin', 'api', 'platform', 'app', 'system', 'www', 'demo', 'auth', 'public', 'login', 'register', 'root', 'mail', 'support',
    ];

    /** @return array<int, string> */
    public static function rules(int $max = 40): array
    {
        return ['required', 'string', 'min:3', "max:{$max}", 'regex:'.self::PATTERN];
    }

    /** Not a system name, not used by an account, and not held by a sign-up request that is still waiting. */
    public static function assertAvailable(string $slug): void
    {
        if (in_array($slug, self::RESERVED, true)) {
            throw ValidationException::withMessages(['slug' => ['اسم النطاق هذا محجوز مسبقاً من قبل النظام.']]);
        }

        if (Tenant::where('slug', $slug)->exists()
            || OrganizationApplication::where('slug', $slug)->where('status', 'pending')->exists()) {
            throw ValidationException::withMessages(['slug' => ['اسم النطاق مستخدم بالفعل، يرجى اختيار اسم آخر.']]);
        }
    }
}
