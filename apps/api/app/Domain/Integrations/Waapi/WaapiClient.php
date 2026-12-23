<?php

namespace App\Domain\Integrations\Waapi;

use App\Domain\Integrations\Exceptions\ProviderException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * HTTP adapter for WAAPI by Octopus Team (https://waapi.octopusteam.net/docs).
 * AGENTS §3: Kept behind an adapter; secrets never enter logs.
 */
class WaapiClient
{
    public function __construct(
        private readonly string $authKey,
        private readonly string $baseUrl = 'https://waapi.octopusteam.net/api',
        private readonly ?string $appKey = null,
        private readonly int $timeout = 15,
    ) {}

    /**
     * Normalize Egyptian, Saudi, and international phone numbers to digits-only international format.
     */
    public static function normalizePhone(string $phone): string
    {
        $digits = preg_replace('/[^\d]/', '', $phone) ?? '';

        if (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        }

        if (preg_match('/^05\d{8}$/', $digits) === 1) {
            return '966'.substr($digits, 1);
        }

        if (preg_match('/^01[0125]\d{8}$/', $digits) === 1) {
            return '20'.substr($digits, 1);
        }

        return $digits;
    }

    public function listDevices(): array
    {
        return $this->request('get', '/devices');
    }

    public function createDevice(string $name): array
    {
        return $this->request('post', '/devices', ['name' => $name]);
    }

    public function updateDevice(string $uuid, array $data): array
    {
        return $this->request('put', "/devices/{$uuid}", $data);
    }

    public function deleteDevice(string $uuid): array
    {
        return $this->request('delete', "/devices/{$uuid}");
    }

    public function getQr(string $deviceId): array
    {
        return $this->request('get', '/get-qr', ['device_id' => $deviceId]);
    }

    public function getDeviceStatus(string $deviceId): array
    {
        return $this->request('post', '/get-status', [
            'authkey' => $this->authKey,
            'device_id' => $deviceId,
        ]);
    }

    public function listApps(): array
    {
        return $this->request('get', '/apps');
    }

    public function createApp(string $deviceId, string $name): array
    {
        return $this->request('post', '/apps', [
            'device_id' => $deviceId,
            'name' => $name,
        ]);
    }

    public function deleteApp(string $uuid): array
    {
        return $this->request('delete', "/apps/{$uuid}");
    }

    public function listGroups(string $deviceId): array
    {
        return $this->request('get', '/groups', [
            'authkey' => $this->authKey,
            'device_id' => $deviceId,
        ]);
    }

    public function sendGroupMessage(string $deviceId, string $groupId, string $message): array
    {
        return $this->request('post', '/groups/send-message', [
            'authkey' => $this->authKey,
            'device_id' => $deviceId,
            'group_id' => $groupId,
            'message' => $message,
        ]);
    }

    /**
     * Auto-routing message send via POST /send-message (authkey header only).
     */
    public function sendMessage(array $payload): array
    {
        return $this->request('post', '/send-message', $payload);
    }

    /**
     * Classic app-bound message send via POST /create-message.
     */
    public function createMessage(array $payload): array
    {
        $body = array_merge([
            'authkey' => $this->authKey,
            'appkey' => $payload['appkey'] ?? $this->appKey,
        ], $payload);

        return $this->request('post', '/create-message', $body);
    }

    public function sendConversationMessage(array $payload): array
    {
        $body = array_merge([
            'authkey' => $this->authKey,
            'appkey' => $payload['appkey'] ?? $this->appKey,
        ], $payload);

        return $this->request('post', '/conversations/send-message', $body);
    }

    public function getMessageStatus(string|int $messageId): array
    {
        return $this->request('get', "/messages/{$messageId}/status", [], [
            'X-Auth-Key' => $this->authKey,
        ]);
    }

    public function getBulkMessageStatus(array $messageIds): array
    {
        return $this->request('post', '/messages/status', [
            'message_ids' => array_values($messageIds),
        ], [
            'X-Auth-Key' => $this->authKey,
        ]);
    }

    public function getWebhookSettings(): array
    {
        return $this->request('get', '/webhook-settings');
    }

    public function updateWebhookSettings(string $webhookUrl): array
    {
        return $this->request('post', '/webhook-settings', [
            'webhook_url' => $webhookUrl,
        ]);
    }

    public function getContactPresence(string $phone, string $deviceId, int $timeoutMs = 5000): array
    {
        return $this->request('get', '/contact-presence', [
            'phone' => $phone,
            'device_id' => $deviceId,
            'timeout_ms' => $timeoutMs,
        ]);
    }

    public function getProfilePictures(array $phones, string $deviceId, bool $isGroup = false): array
    {
        return $this->request('get', '/get-profile-pictures', [
            'phones' => array_values($phones),
            'device_id' => $deviceId,
            'isGroup' => $isGroup ? 1 : 0,
        ]);
    }

    private function http(array $extraHeaders = []): PendingRequest
    {
        return Http::baseUrl(rtrim($this->baseUrl, '/'))
            ->timeout($this->timeout)
            ->acceptJson()
            ->withHeaders(array_merge([
                'authkey' => $this->authKey,
            ], $extraHeaders));
    }

    private function request(string $method, string $path, array $data = [], array $extraHeaders = []): array
    {
        try {
            /** @var Response $response */
            $response = match (strtolower($method)) {
                'get' => $this->http($extraHeaders)->get($path, $data),
                'post' => $this->http($extraHeaders)->post($path, $data),
                'put' => $this->http($extraHeaders)->put($path, $data),
                'delete' => $this->http($extraHeaders)->delete($path, $data),
                default => throw new ProviderException("Unsupported HTTP method [{$method}]"),
            };
        } catch (ProviderException $e) {
            throw $e;
        } catch (Throwable $e) {
            throw new ProviderException('تعذر الاتصال بخدمة WAAPI: '.$e->getMessage(), 0, $e);
        }

        $json = $response->json();
        if (! $response->successful()) {
            $message = is_array($json)
                ? ($json['message'] ?? $json['error'] ?? 'WAAPI HTTP '.$response->status())
                : 'WAAPI HTTP '.$response->status();

            throw new ProviderException((string) $message, $response->status());
        }

        return is_array($json) ? $json : ['raw' => $response->body()];
    }
}
