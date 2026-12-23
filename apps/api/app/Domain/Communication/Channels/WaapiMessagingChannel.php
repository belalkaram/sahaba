<?php

namespace App\Domain\Communication\Channels;

use App\Domain\Integrations\Waapi\WaapiClient;
use App\Models\WhatsAppMessageLog;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * MessagingChannel adapter backed by WAAPI (https://waapi.octopusteam.net/docs).
 */
class WaapiMessagingChannel implements MessagingChannel
{
    public function __construct(
        private readonly WaapiClient $client,
        private readonly bool $useAppEndpoint = false,
    ) {}

    public function sendTemplate(
        string $to,
        string $templateName,
        array $parameters = [],
        array $context = []
    ): MessageSendResult {
        $sanitizedPhone = WaapiClient::normalizePhone($to);
        $rendered = trim((string) ($context['rendered_message'] ?? ''));
        $messageText = $rendered !== '' ? $rendered : $this->formatFallbackText($templateName, $parameters);
        $loggedParams = array_merge($parameters, ['message' => $messageText]);

        try {
            if ($this->useAppEndpoint) {
                $response = $this->client->createMessage([
                    'to' => $sanitizedPhone,
                    'type' => 'text',
                    'message' => $messageText,
                ]);
            } else {
                $response = $this->client->sendMessage([
                    'to' => $sanitizedPhone,
                    'type' => 'text',
                    'message' => $messageText,
                    'custom_data' => [
                        'template_name' => $templateName,
                        'event_key' => $context['event_key'] ?? null,
                    ],
                ]);
            }

            $providerId = (string) ($response['data']['id'] ?? $response['message_id'] ?? $response['id'] ?? '');
            $this->persistLog($context, $sanitizedPhone, $templateName, $loggedParams, 'sent', $providerId ?: null, null);

            return new MessageSendResult(
                successful: true,
                messageId: $providerId ?: null,
                status: 'sent'
            );
        } catch (Throwable $e) {
            Log::warning('[WAAPI] Message delivery failed', [
                'to' => $sanitizedPhone,
                'template' => $templateName,
                'error' => $e->getMessage(),
            ]);

            $this->persistLog($context, $sanitizedPhone, $templateName, $loggedParams, 'failed', null, $e->getMessage());

            return new MessageSendResult(
                successful: false,
                error: $e->getMessage(),
                status: 'failed'
            );
        }
    }

    private function formatFallbackText(string $templateName, array $parameters): string
    {
        if (empty($parameters)) {
            return $templateName;
        }

        return $templateName.': '.implode(' | ', array_map('strval', $parameters));
    }

    private function persistLog(
        array $context,
        string $to,
        string $templateName,
        array $parameters,
        string $status,
        ?string $providerMessageId,
        ?string $error
    ): void {
        try {
            WhatsAppMessageLog::create([
                'tenant_id' => $context['tenant_id'] ?? null,
                'recipient_phone' => $to,
                'recipient_user_id' => $context['user_id'] ?? null,
                'event_key' => $context['event_key'] ?? 'manual',
                'template_name' => $templateName,
                'parameters' => $parameters,
                'status' => $status,
                'provider_message_id' => $providerMessageId,
                'error' => $error,
            ]);
        } catch (Throwable $e) {
            Log::warning('[WAAPI] Failed to persist WhatsAppMessageLog', [
                'error' => $e->getMessage(),
            ]);
        }
    }
}
