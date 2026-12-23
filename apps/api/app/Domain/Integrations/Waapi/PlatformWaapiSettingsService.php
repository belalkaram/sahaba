<?php

namespace App\Domain\Integrations\Waapi;

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Models\PlatformSetting;
use Illuminate\Support\Facades\Crypt;
use Throwable;

/**
 * Platform-wide shared WAAPI configuration stored in Control DB (`PlatformSetting`)
 * with optional `.env` fallback (`WAAPI_AUTH_KEY` / `WAAPI_APP_KEY`).
 *
 * Used by the Super Admin to message organizations and teachers, and automatically
 * reused by tenants that have not configured their own WAAPI credentials.
 */
class PlatformWaapiSettingsService
{
    public function status(): array
    {
        $resolved = $this->resolveCredentials();
        $hasAuth = $resolved['auth_key'] !== null && $resolved['auth_key'] !== '';
        $hasApp = $resolved['app_key'] !== null && $resolved['app_key'] !== '';
        $enabledFlag = $resolved['source'] === 'env'
            ? (bool) PlatformSetting::getValue(PlatformSetting::WAAPI_ENABLED, true)
            : (bool) PlatformSetting::getValue(PlatformSetting::WAAPI_ENABLED, false);

        return [
            'configured' => $hasAuth,
            'enabled' => $enabledFlag && $hasAuth,
            'source' => $resolved['source'],
            'base_url' => $resolved['base_url'],
            'has_auth_key' => $hasAuth,
            'auth_key_masked' => $this->mask($resolved['auth_key']),
            'has_app_key' => $hasApp,
            'app_key_masked' => $this->mask($resolved['app_key']),
        ];
    }

    /**
     * @param  array{enabled?:bool, base_url?:string|null, auth_key?:string|null, app_key?:string|null}  $data
     */
    public function update(array $data, ?string $updatedBy = null): array
    {
        $cleanBaseUrl = null;
        if (array_key_exists('base_url', $data) && $data['base_url'] !== null && trim($data['base_url']) !== '') {
            $cleanBaseUrl = rtrim(trim($data['base_url']), '/');
            WaapiSettingsService::assertSafeBaseUrl($cleanBaseUrl);
        }

        if ($cleanBaseUrl !== null) {
            PlatformSetting::setValue(PlatformSetting::WAAPI_BASE_URL, $cleanBaseUrl, $updatedBy);
        }

        $hasAuthKeyInput = array_key_exists('auth_key', $data) && $data['auth_key'] !== null && trim($data['auth_key']) !== '';
        if ($hasAuthKeyInput) {
            PlatformSetting::setValue(PlatformSetting::WAAPI_AUTH_KEY, Crypt::encryptString(trim($data['auth_key'])), $updatedBy);
        }

        if (array_key_exists('enabled', $data)) {
            PlatformSetting::setValue(PlatformSetting::WAAPI_ENABLED, (bool) $data['enabled'], $updatedBy);
        } elseif ($hasAuthKeyInput) {
            PlatformSetting::setValue(PlatformSetting::WAAPI_ENABLED, true, $updatedBy);
        }

        if (array_key_exists('app_key', $data)) {
            $val = $data['app_key'] !== null ? trim($data['app_key']) : '';
            PlatformSetting::setValue(
                PlatformSetting::WAAPI_APP_KEY,
                $val !== '' ? Crypt::encryptString($val) : null,
                $updatedBy
            );
        }

        return $this->status();
    }

    public function disconnect(?string $updatedBy = null): array
    {
        PlatformSetting::setValue(PlatformSetting::WAAPI_ENABLED, false, $updatedBy);
        PlatformSetting::setValue(PlatformSetting::WAAPI_AUTH_KEY, null, $updatedBy);
        PlatformSetting::setValue(PlatformSetting::WAAPI_APP_KEY, null, $updatedBy);

        return $this->status();
    }

    public function isEnabled(): bool
    {
        return (bool) $this->status()['enabled'];
    }

    public function hasAppKey(): bool
    {
        return (bool) $this->status()['has_app_key'];
    }

    public function client(): WaapiClient
    {
        $resolved = $this->resolveCredentials();
        if ($resolved['auth_key'] === null || $resolved['auth_key'] === '') {
            throw new ProviderException('لم يتم ضبط مفتاح Auth Key لحساب WAAPI الخاص بالمنصة.', 422);
        }

        $timeout = (int) config('services.waapi.timeout', 15);

        return new WaapiClient($resolved['auth_key'], $resolved['base_url'], $resolved['app_key'], $timeout);
    }

    /**
     * @return array{auth_key: ?string, app_key: ?string, base_url: string, source: string}
     */
    private function resolveCredentials(): array
    {
        $dbAuth = $this->decryptSetting(PlatformSetting::WAAPI_AUTH_KEY);
        $dbApp = $this->decryptSetting(PlatformSetting::WAAPI_APP_KEY);
        $baseUrl = (string) PlatformSetting::getValue(
            PlatformSetting::WAAPI_BASE_URL,
            config('services.waapi.base_url', 'https://waapi.octopusteam.net/api')
        );

        if ($dbAuth !== null && $dbAuth !== '') {
            return [
                'auth_key' => $dbAuth,
                'app_key' => $dbApp,
                'base_url' => $baseUrl,
                'source' => 'settings',
            ];
        }

        $envAuth = trim((string) config('services.waapi.auth_key', ''));
        $envApp = trim((string) config('services.waapi.app_key', ''));

        if ($envAuth !== '') {
            return [
                'auth_key' => $envAuth,
                'app_key' => $envApp !== '' ? $envApp : null,
                'base_url' => $baseUrl,
                'source' => 'env',
            ];
        }

        return [
            'auth_key' => null,
            'app_key' => null,
            'base_url' => $baseUrl,
            'source' => 'none',
        ];
    }

    private function decryptSetting(string $key): ?string
    {
        $raw = PlatformSetting::getValue($key);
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
