<?php

namespace App\Domain\Integrations\Google;

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Exceptions\ProviderTimeoutException;
use App\Domain\Integrations\Google\Drive\DriveAccess;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Google Drive v3 REST calls (ADR-008, ADR-009). Every call names the Drive it acts on: the academy's own
 * connection or a platform storage account.
 */
class GoogleDriveClient
{
    public const API = 'https://www.googleapis.com/drive/v3';

    public const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

    public const FILE_FIELDS = 'id,name,mimeType,size,trashed,parents,videoMediaMetadata';

    /** Multipart upload threshold (5 MiB); larger files use chunked resumable upload. */
    public const MULTIPART_MAX_BYTES = 5 * 1024 * 1024;

    /** Resumable chunk size (8 MiB — multiple of 256 KiB per Google Drive v3 spec). */
    public const CHUNK_BYTES = 8 * 1024 * 1024;

    public function createFolder(DriveAccess $access, string $name, ?string $parentId = null): string
    {
        $body = ['name' => $name, 'mimeType' => 'application/vnd.google-apps.folder'];
        if ($parentId) {
            $body['parents'] = [$parentId];
        }

        return (string) $this->send($access, fn (PendingRequest $http) => $http->post(self::API.'/files?fields=id', $body))->json('id');
    }

    /** An existing folder that is not in the trash. */
    public function folderUsable(DriveAccess $access, ?string $folderId): bool
    {
        if (! $folderId) {
            return false;
        }
        $folder = $this->getFile($access, $folderId, 'id,trashed');

        return $folder !== null && ! ($folder['trashed'] ?? false);
    }

    /** Open a resumable session; the browser then PUTs the bytes straight to Google. */
    public function startResumableUpload(DriveAccess $access, string $folderId, string $name, string $mimeType, int $size, ?string $origin): string
    {
        $response = $this->send($access, function (PendingRequest $http) use ($folderId, $name, $mimeType, $size, $origin) {
            $headers = ['X-Upload-Content-Type' => $mimeType, 'X-Upload-Content-Length' => (string) $size];
            if ($origin) {
                $headers['Origin'] = $origin; // Google then answers the browser's CORS requests for this session
            }

            return $http->withHeaders($headers)->post(self::UPLOAD_API.'?uploadType=resumable&fields='.self::FILE_FIELDS, [
                'name' => $name,
                'mimeType' => $mimeType,
                'parents' => [$folderId],
            ]);
        });

        $location = $response->header('Location');
        if (! $location) {
            throw new ProviderException('Google did not return an upload session.', 'google_drive');
        }

        return $location;
    }

    /**
     * Ask the session how many bytes Google holds. `file` is set once every byte arrived.
     *
     * @return array{complete: bool, received_bytes: int, file: array<string, mixed>|null}
     */
    public function resumableStatus(DriveAccess $access, string $sessionUrl, int $size): array
    {
        try {
            $response = Http::withToken($access->accessToken())
                ->withHeaders(['Content-Range' => 'bytes */'.$size])
                ->timeout(20)
                ->withBody('', 'application/octet-stream')
                ->put($sessionUrl);
        } catch (ConnectionException $e) {
            throw new ProviderTimeoutException('Google Drive did not answer.', 'google_drive', 504, $e);
        }

        if (in_array($response->status(), [200, 201], true) && $response->json('id')) {
            return ['complete' => true, 'received_bytes' => $size, 'file' => $response->json()];
        }

        if ($response->status() === 308) {
            // "Range: bytes=0-N" means N+1 bytes arrived; no header means nothing arrived yet.
            $received = preg_match('/bytes=0-(\d+)/', (string) $response->header('Range'), $m) ? ((int) $m[1]) + 1 : 0;

            return ['complete' => false, 'received_bytes' => $received, 'file' => null];
        }

        throw new ProviderException('Google Drive upload session is no longer valid ('.$response->status().').', 'google_drive');
    }

    /**
     * @return array<string, mixed>|null null when the file does not exist or these credentials cannot see it
     */
    public function getFile(DriveAccess $access, string $fileId, string $fields = self::FILE_FIELDS): ?array
    {
        try {
            $response = Http::withToken($access->accessToken())->acceptJson()->timeout(15)
                ->get(self::API.'/files/'.rawurlencode($fileId), ['fields' => $fields, 'supportsAllDrives' => 'true']);
        } catch (ConnectionException $e) {
            throw new ProviderTimeoutException('Google Drive did not answer.', 'google_drive', 504, $e);
        }

        if (in_array($response->status(), [403, 404], true)) {
            return null;
        }

        $this->assertOk($response);

        return $response->json();
    }

    /** Needed for the /preview iframe: students do not sign in to Google (ADR-008, Sharing). */
    public function shareAnyoneWithLink(DriveAccess $access, string $fileId): void
    {
        $this->send($access, fn (PendingRequest $http) => $http->post(
            self::API.'/files/'.rawurlencode($fileId).'/permissions?fields=id',
            ['type' => 'anyone', 'role' => 'reader', 'allowFileDiscovery' => false],
        ));
    }

    /**
     * Multipart upload for in-memory payloads and files up to MULTIPART_MAX_BYTES (5 MiB).
     * Files stay private (never shared publicly); the API streams them after authorization.
     *
     * @return array<string, mixed>
     */
    public function uploadContents(DriveAccess $access, string $folderId, string $name, string $mimeType, string $contents): array
    {
        $safeMime = trim((string) preg_replace('/[\r\n]+/', ' ', $mimeType)) ?: 'application/octet-stream';
        $boundary = 'sahaba-'.bin2hex(random_bytes(16));
        $metadata = json_encode(['name' => $name, 'parents' => [$folderId]], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

        $body = "--{$boundary}\r\n"
            ."Content-Type: application/json; charset=UTF-8\r\n\r\n"
            ."{$metadata}\r\n"
            ."--{$boundary}\r\n"
            ."Content-Type: {$safeMime}\r\n\r\n"
            ."{$contents}\r\n"
            ."--{$boundary}--\r\n";

        try {
            $response = Http::withToken($access->accessToken())
                ->acceptJson()
                ->timeout(60)
                ->withBody($body, 'multipart/related; boundary='.$boundary)
                ->post(self::UPLOAD_API.'?uploadType=multipart&fields='.self::FILE_FIELDS);
        } catch (ConnectionException $e) {
            throw new ProviderTimeoutException('Google Drive did not answer.', 'google_drive', 504, $e);
        }

        $this->assertOk($response);

        $fileId = (string) ($response->json('id') ?? '');
        if ($fileId === '') {
            throw new ProviderException('Google Drive did not return a file ID.', 'google_drive');
        }

        return (array) $response->json();
    }

    /**
     * Upload a local temp file to Drive: multipart for <= 5 MiB, chunked resumable stream for larger files.
     * Files stay private (never shared publicly).
     *
     * @return array<string, mixed>
     */
    public function uploadFile(DriveAccess $access, string $folderId, string $name, string $mimeType, string $localFilePath, int $sizeBytes): array
    {
        $safeMime = trim((string) preg_replace('/[\r\n]+/', ' ', $mimeType)) ?: 'application/octet-stream';

        if ($sizeBytes <= self::MULTIPART_MAX_BYTES) {
            $contents = @file_get_contents($localFilePath);
            if ($contents === false) {
                throw new ProviderException('Unable to read uploaded file before sending to Google Drive.', 'google_drive');
            }

            return $this->uploadContents($access, $folderId, $name, $safeMime, $contents);
        }

        $sessionUrl = $this->startResumableUpload($access, $folderId, $name, $safeMime, $sizeBytes, null);
        $handle = @fopen($localFilePath, 'rb');
        if ($handle === false) {
            throw new ProviderException('Unable to open uploaded file for Google Drive streaming.', 'google_drive');
        }

        try {
            $offset = 0;
            while (! feof($handle) && $offset < $sizeBytes) {
                $chunk = fread($handle, self::CHUNK_BYTES);
                if ($chunk === false) {
                    throw new ProviderException('Failed reading uploaded file chunk.', 'google_drive');
                }
                $len = strlen($chunk);
                if ($len === 0) {
                    break;
                }

                $end = $offset + $len - 1;

                try {
                    $response = Http::withToken($access->accessToken())
                        ->withHeaders([
                            'Content-Range' => "bytes {$offset}-{$end}/{$sizeBytes}",
                            'Content-Length' => (string) $len,
                        ])
                        ->timeout(120)
                        ->withBody($chunk, $safeMime)
                        ->put($sessionUrl);
                } catch (ConnectionException $e) {
                    throw new ProviderTimeoutException('Google Drive did not answer.', 'google_drive', 504, $e);
                }

                if (in_array($response->status(), [200, 201], true) && $response->json('id')) {
                    return (array) $response->json();
                }

                if ($response->status() === 308) {
                    $offset += $len;

                    continue;
                }

                $this->assertOk($response);
            }
        } finally {
            fclose($handle);
        }

        throw new ProviderException('Google Drive did not finalize the uploaded file.', 'google_drive');
    }

    /** Stream file content directly from Google Drive. Returns null on 403/404. */
    public function download(DriveAccess $access, string $fileId): ?Response
    {
        try {
            $response = Http::withToken($access->accessToken())
                ->timeout(120)
                ->withOptions(['stream' => true])
                ->get(self::API.'/files/'.rawurlencode($fileId), ['alt' => 'media', 'supportsAllDrives' => 'true']);
        } catch (ConnectionException $e) {
            throw new ProviderTimeoutException('Google Drive did not answer.', 'google_drive', 504, $e);
        }

        if (in_array($response->status(), [403, 404], true)) {
            return null;
        }

        $this->assertOk($response);

        return $response;
    }

    /** Delete a file from Google Drive (404 treated as already deleted). */
    public function deleteFile(DriveAccess $access, string $fileId): void
    {
        try {
            $response = Http::withToken($access->accessToken())
                ->acceptJson()
                ->timeout(20)
                ->delete(self::API.'/files/'.rawurlencode($fileId), ['supportsAllDrives' => 'true']);
        } catch (ConnectionException $e) {
            throw new ProviderTimeoutException('Google Drive did not answer.', 'google_drive', 504, $e);
        }

        if ($response->status() === 404) {
            return;
        }

        $this->assertOk($response);
    }

    /**
     * Account storage as Google reports it (ADR-009). `limit` is null for unlimited plans.
     *
     * @return array{limit: int|null, usage: int}
     */
    public function storageQuota(DriveAccess $access): array
    {
        $quota = $this->send($access, fn (PendingRequest $http) => $http->get(self::API.'/about', ['fields' => 'storageQuota']))
            ->json('storageQuota') ?? [];

        return [
            'limit' => isset($quota['limit']) ? (int) $quota['limit'] : null,
            'usage' => (int) ($quota['usage'] ?? 0),
        ];
    }

    private function send(DriveAccess $access, callable $call): Response
    {
        try {
            $response = $call(Http::withToken($access->accessToken())->acceptJson()->timeout(20));
        } catch (ConnectionException $e) {
            throw new ProviderTimeoutException('Google Drive did not answer.', 'google_drive', 504, $e);
        }

        $this->assertOk($response);

        return $response;
    }

    private function assertOk(Response $response): void
    {
        if ($response->status() === 401) {
            throw new GoogleNotConnectedException('Google rejected the access token.');
        }

        if (! $response->successful()) {
            $reason = $response->json('error.errors.0.reason') ?? $response->json('error.status') ?? $response->status();

            throw new ProviderException('Google Drive request failed: '.$reason, 'google_drive');
        }
    }
}
