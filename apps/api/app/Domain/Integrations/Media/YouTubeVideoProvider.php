<?php

namespace App\Domain\Integrations\Media;

use App\Domain\Integrations\Contracts\VideoProviderInterface;
use App\Domain\Integrations\DTOs\VideoUploadRequest;
use App\Domain\Integrations\DTOs\VideoUploadResponse;
use App\Domain\Integrations\Exceptions\ProviderException;

class YouTubeVideoProvider implements VideoProviderInterface
{
    public function getProviderName(): string
    {
        return 'youtube';
    }

    public function getEmbedUrl(string $externalVideoId, array $options = []): string
    {
        $cleanId = self::extractVideoId($externalVideoId) ?? $externalVideoId;

        return "https://www.youtube-nocookie.com/embed/{$cleanId}?rel=0&modestbranding=1";
    }

    public static function extractVideoId(string $input): ?string
    {
        $trimmed = trim($input);
        if (preg_match('/^[a-zA-Z0-9_-]{11}$/', $trimmed) === 1) {
            return $trimmed;
        }

        if (preg_match('~(?:youtube\.com/(?:watch\?.*?v=|embed/|shorts/|live/)|youtu\.be/)([a-zA-Z0-9_-]{11})~i', $trimmed, $m) === 1) {
            return $m[1];
        }

        return null;
    }

    public function uploadVideo(VideoUploadRequest $request): VideoUploadResponse
    {
        if (! $request->externalId) {
            throw new ProviderException('أدخل رابط فيديو YouTube صحيح.');
        }

        $id = self::extractVideoId($request->externalId);
        if (! $id) {
            throw new InvalidDriveLinkException('رابط YouTube غير صالح. تأكد من نسخ رابط الفيديو الصحيح.');
        }

        return new VideoUploadResponse(
            externalVideoId: $id,
            embedUrl: $this->getEmbedUrl($id),
            playbackUrl: "https://www.youtube.com/watch?v={$id}",
            status: 'ready',
            provider: 'youtube',
            durationSeconds: null,
            sizeBytes: null,
            rawPayload: [
                'video_id' => $id,
                'name' => $request->title,
                'status' => 'available',
            ]
        );
    }

    public function getVideoStatus(string $externalVideoId): string
    {
        return 'ready';
    }

    public function verifyWebhookSignature(string $payload, string $signature, string $secret): bool
    {
        $computed = hash_hmac('sha256', $payload, $secret);

        return hash_equals($computed, $signature);
    }
}
