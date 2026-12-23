<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Platform-wide setting stored in the Control DB (R7F, OD-20).
 */
class PlatformSetting extends Model
{
    public const DEMO_LOGIN_ENABLED = 'demo_login_enabled';

    /** ADR-012 §1 (SEG-8): super admin switch for public content-creator sign-ups (default off). */
    public const CREATOR_SIGNUP_ENABLED = 'creator_signup_enabled';

    /** The platform's main email: told when a student signs up with any academy. Empty = no mail. */
    public const NOTIFICATION_EMAIL = 'notification_email';

    /** Shared platform WAAPI account used by Super Admin and as fallback for tenants. */
    public const WAAPI_ENABLED = 'waapi_enabled';

    public const WAAPI_BASE_URL = 'waapi_base_url';

    public const WAAPI_AUTH_KEY = 'waapi_auth_key';

    public const WAAPI_APP_KEY = 'waapi_app_key';

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = ['key', 'value', 'updated_by'];

    protected $casts = ['value' => 'array'];

    public static function getValue(string $key, mixed $default = null): mixed
    {
        $row = static::query()->find($key);

        return $row ? ($row->value['v'] ?? $default) : $default;
    }

    public static function setValue(string $key, mixed $value, ?string $updatedBy = null): void
    {
        static::query()->updateOrCreate(
            ['key' => $key],
            ['value' => ['v' => $value], 'updated_by' => $updatedBy]
        );
    }
}
