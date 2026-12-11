<?php

namespace App\Domain\Integrations\Waapi;

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Models\TenantSetting;
use Illuminate\Support\Facades\Crypt;
use Throwable;

/**
 * Per-tenant WAAPI configuration & credential store.
 * Keys are encrypted at rest in TenantSetting and never returned in plaintext.
 */
class WaapiSettingsService
{
    public function status(): array
    {
        $authKey = $this->decryptSetting(TenantSetting::WAAPI_AUTH_KEY);
        $appKey = $this->decryptSetting(TenantSetting::WAAPI_APP_KEY);
        $baseUrl = (string) (TenantSetting::getValue(
            TenantSetting::WAAPI_BASE_URL,
            config('services.waapi.base_url', 'https://waapi.octopusteam.net/api')
        ));
        $enabled = (bool) TenantSetting::getValue(TenantSetting::WAAPI_ENABLED, false);
        $defaultDeviceId = TenantSetting::getValue(TenantSetting::WAAPI_DEFAULT_DEVICE_ID);

        return [
            'configured' => $authKey !== null && $authKey !== '',
            'enabled' => $enabled && $authKey !== null && $authKey !== '',
            'base_url' => $baseUrl,
            'has_auth_key' => $authKey !== null && $authKey !== '',
            'auth_key_masked' => $this->mask($authKey),
            'has_app_key' => $appKey !== null && $appKey !== '',
            'app_key_masked' => $this->mask($appKey),
            'default_device_id' => $defaultDeviceId ?: null,
        ];
    }

    /**
     * @param  array{enabled?:bool, base_url?:string|null, auth_key?:string|null, app_key?:string|null, default_device_id?:string|null}  $data
     */
    public function update(array $data): array
    {
        if (array_key_exists('enabled', $data)) {
            TenantSetting::setValue(TenantSetting::WAAPI_ENABLED, (bool) $data['enabled']);
        }

        if (array_key_exists('base_url', $data) && $data['base_url'] !== null && trim($data['base_url']) !== '') {
            TenantSetting::setValue(TenantSetting::WAAPI_BASE_URL, rtrim(trim($data['base_url']), '/'));
        }

        if (array_key_exists('auth_key', $data) && $data['auth_key'] !== null && trim($data['auth_key']) !== '') {
            TenantSetting::setValue(TenantSetting::WAAPI_AUTH_KEY, Crypt::encryptString(trim($data['auth_key'])));
        }

        if (array_key_exists('app_key', $data)) {
            $val = $data['app_key'] !== null ? trim($data['app_key']) : '';
            TenantSetting::setValue(
                TenantSetting::WAAPI_APP_KEY,
                $val !== '' ? Crypt::encryptString($val) : null
            );
        }

        if (array_key_exists('default_device_id', $data)) {
            $val = $data['default_device_id'] !== null ? trim($data['default_device_id']) : '';
            TenantSetting::setValue(TenantSetting::WAAPI_DEFAULT_DEVICE_ID, $val !== '' ? $val : null);
        }

        return $this->status();
    }

    public function disconnect(): array
    {
        TenantSetting::setValue(TenantSetting::WAAPI_ENABLED, false);
        TenantSetting::setValue(TenantSetting::WAAPI_AUTH_KEY, null);
        TenantSetting::setValue(TenantSetting::WAAPI_APP_KEY, null);
        TenantSetting::setValue(TenantSetting::WAAPI_DEFAULT_DEVICE_ID, null);

        return $this->status();
    }

    public function client(): WaapiClient
    {
        $authKey = $this->decryptSetting(TenantSetting::WAAPI_AUTH_KEY);
        if ($authKey === null || $authKey === '') {
            throw new ProviderException('لم يتم ضبط مفتاح Auth Key الخاص بـ WAAPI لهذه المؤسسة.', 422);
        }

        $appKey = $this->decryptSetting(TenantSetting::WAAPI_APP_KEY);
        $baseUrl = (string) (TenantSetting::getValue(
            TenantSetting::WAAPI_BASE_URL,
            config('services.waapi.base_url', 'https://waapi.octopusteam.net/api')
        ));
        $timeout = (int) config('services.waapi.timeout', 15);

        return new WaapiClient($authKey, $baseUrl, $appKey, $timeout);
    }

    public function isEnabled(): bool
    {
        $authKey = $this->decryptSetting(TenantSetting::WAAPI_AUTH_KEY);

        return (bool) TenantSetting::getValue(TenantSetting::WAAPI_ENABLED, false)
            && $authKey !== null
            && $authKey !== '';
    }

    private function decryptSetting(string $key): ?string
    {
        $raw = TenantSetting::getValue($key);
        if (! is_string($raw) || $raw === '') {
            return null;
        }

        try {
            return Crypt::decryptString($raw);
        } catch (Throwable) {
            return null;
        }
    }

    private function mask(?string $secret): ?string
    {
        if ($secret === null || $secret === '') {
            return null;
        }

        $len = strlen($secret);
        if ($len <= 4) {
            return str_repeat('•', $len);
        }

        return str_repeat('•', min(12, $len - 4)).substr($secret, -4);
    }
}
