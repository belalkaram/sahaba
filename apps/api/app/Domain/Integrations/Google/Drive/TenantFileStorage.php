<?php

namespace App\Domain\Integrations\Google\Drive;

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Google\GoogleDriveClient;
use App\Domain\Integrations\Google\GoogleNotConnectedException;
use App\Models\Tenant;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantRunner;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Unified storage layer that routes all uploaded and generated files exclusively to Google Drive
 * (academy Drive or Platform Drive Pool, ADR-008/009/013) with zero local disk writes by default.
 *
 * Encoded reference URIs fit inside existing varchar(255) path columns:
 * - Tenant Drive: gdrive://tenant/{tenantSlug}/{category}/{fileId}.{ext}
 * - Pool Drive:   gdrive://pool/{accountUuid}/{tenantSlug}/{category}/{fileId}.{ext}
 */
class TenantFileStorage
{
    public const DRIVE_PREFIX = 'gdrive://';

    private const STREAM_CHUNK_BYTES = 65536;

    /** @var array<string, string> */
    private const EXTENSION_MIME_MAP = [
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'webp' => 'image/webp',
        'gif' => 'image/gif',
        'pdf' => 'application/pdf',
        'doc' => 'application/msword',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'xls' => 'application/vnd.ms-excel',
        'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'ppt' => 'application/vnd.ms-powerpoint',
        'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'odt' => 'application/vnd.oasis.opendocument.text',
        'ods' => 'application/vnd.oasis.opendocument.spreadsheet',
        'odp' => 'application/vnd.oasis.opendocument.presentation',
        'rtf' => 'application/rtf',
        'txt' => 'text/plain; charset=UTF-8',
        'csv' => 'text/csv; charset=UTF-8',
        'zip' => 'application/zip',
        'rar' => 'application/vnd.rar',
        '7z' => 'application/x-7z-compressed',
        'mp3' => 'audio/mpeg',
        'wav' => 'audio/wav',
        'm4a' => 'audio/mp4',
        'ogg' => 'audio/ogg',
        'aac' => 'audio/aac',
        'mp4' => 'video/mp4',
        'webm' => 'video/webm',
        'mov' => 'video/quicktime',
    ];

    public function __construct(
        private readonly DriveStorage $driveStorage,
        private readonly GoogleDriveClient $drive,
        private readonly TenantContext $tenantContext,
        private readonly TenantRunner $tenantRunner,
    ) {}

    public function isGoogleDriveMode(): bool
    {
        return strtolower(trim((string) config('filesystems.uploads_driver', 'google_drive'))) !== 'local';
    }

    public function isDrivePath(?string $path): bool
    {
        return is_string($path) && str_starts_with($path, self::DRIVE_PREFIX);
    }

    /**
     * @return array{kind: 'tenant'|'pool', account_id: string|null, tenant_slug: string, category: string, file_id: string, extension: string}|null
     */
    public function parseDrivePath(?string $path): ?array
    {
        if (! is_string($path) || $path === '' || str_contains($path, '..') || preg_match('/[\x00-\x1F\x7F]/', $path)) {
            return null;
        }

        if (preg_match('#^gdrive://tenant/([A-Za-z0-9_-]{1,80})/([a-z0-9-]{1,32})/([A-Za-z0-9_-]{4,128})\.([a-z0-9]{1,12})$#i', $path, $m)) {
            return [
                'kind' => 'tenant',
                'account_id' => null,
                'tenant_slug' => $m[1],
                'category' => strtolower($m[2]),
                'file_id' => $m[3],
                'extension' => strtolower($m[4]),
            ];
        }

        if (preg_match('#^gdrive://pool/([0-9a-fA-F-]{36})/([A-Za-z0-9_-]{1,80})/([a-z0-9-]{1,32})/([A-Za-z0-9_-]{4,128})\.([a-z0-9]{1,12})$#i', $path, $m)) {
            return [
                'kind' => 'pool',
                'account_id' => $m[1],
                'tenant_slug' => $m[2],
                'category' => strtolower($m[3]),
                'file_id' => $m[4],
                'extension' => strtolower($m[5]),
            ];
        }

        return null;
    }

    public function isOwnedDrivePath(?string $path, string $tenantSlug, ?string $categoryPrefix = null): bool
    {
        $parsed = $this->parseDrivePath($path);
        if ($parsed === null || $parsed['tenant_slug'] !== $tenantSlug) {
            return false;
        }

        if ($categoryPrefix !== null && ! str_starts_with($parsed['category'], strtolower($categoryPrefix))) {
            return false;
        }

        return true;
    }

    public function extension(?string $path): string
    {
        if (! is_string($path) || $path === '') {
            return '';
        }

        if ($this->isDrivePath($path)) {
            return $this->parseDrivePath($path)['extension'] ?? '';
        }

        return strtolower((string) pathinfo($path, PATHINFO_EXTENSION));
    }

    public function uploadFile(
        UploadedFile $file,
        Tenant $tenant,
        string $category,
        ?string $displayName = null,
        string $legacyDisk = 'local',
        ?string $legacyDir = null,
        ?string $legacyFilename = null,
    ): string {
        if (! $this->isGoogleDriveMode()) {
            $dir = $legacyDir ?? 'tenants/'.$tenant->slug.'/'.$category;

            return $legacyFilename !== null
                ? (string) $file->storeAs($dir, $legacyFilename, $legacyDisk)
                : (string) $file->store($dir, $legacyDisk);
        }

        $realPath = $file->getRealPath();
        if ($realPath === false || ! is_file($realPath)) {
            throw new ProviderException('Uploaded file could not be read for Google Drive transfer.', 'google_drive');
        }

        $size = max(1, (int) ($file->getSize() ?: @filesize($realPath) ?: 1));
        $ext = $this->sanitizeExtension($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'bin');
        $mime = $file->getMimeType() ?: $file->getClientMimeType() ?: ($this->mimeForExtension($ext) ?? 'application/octet-stream');
        $safeCategory = $this->sanitizeCategory($category);
        $driveName = $safeCategory.'__'.($displayName ? $this->sanitizeDriveName($displayName) : Str::uuid7()->toString().'.'.$ext);

        $target = $this->driveStorage->targetForUpload($tenant, $size, now()->addMinutes(15));
        try {
            $created = $this->drive->uploadFile($target->access, $target->folderId, $driveName, $mime, $realPath, $size);
            $this->recordPoolUsage($target->access, $size);
        } finally {
            $this->driveStorage->release($target->reservationId);
        }

        return $this->encodeDrivePath($target->access->storageRef(), $tenant->slug, $safeCategory, (string) $created['id'], $ext);
    }

    public function putContents(
        string $contents,
        Tenant $tenant,
        string $category,
        string $filename,
        string $mimeType,
        string $legacyDisk = 'local',
        ?string $legacyPath = null,
    ): string {
        if (! $this->isGoogleDriveMode()) {
            $path = $legacyPath ?? 'tenants/'.$tenant->slug.'/'.$category.'/'.$filename;
            Storage::disk($legacyDisk)->put($path, $contents);

            return $path;
        }

        $size = max(1, strlen($contents));
        $ext = $this->sanitizeExtension((string) pathinfo($filename, PATHINFO_EXTENSION) ?: 'bin');
        $safeCategory = $this->sanitizeCategory($category);
        $driveName = $safeCategory.'__'.$this->sanitizeDriveName($filename);

        $target = $this->driveStorage->targetForUpload($tenant, $size, now()->addMinutes(15));
        try {
            $created = $this->drive->uploadContents($target->access, $target->folderId, $driveName, $mimeType, $contents);
            $this->recordPoolUsage($target->access, $size);
        } finally {
            $this->driveStorage->release($target->reservationId);
        }

        return $this->encodeDrivePath($target->access->storageRef(), $tenant->slug, $safeCategory, (string) $created['id'], $ext);
    }

    public function getContents(?string $path, ?Tenant $tenant = null, string $legacyDisk = 'local'): ?string
    {
        if (! is_string($path) || $path === '') {
            return null;
        }

        if ($this->isDrivePath($path)) {
            $parsed = $this->parseDrivePath($path);
            if ($parsed === null) {
                return null;
            }

            $response = $this->withDriveAccess($parsed, $tenant, fn (DriveAccess $access) => $this->drive->download($access, $parsed['file_id']));

            return $response?->body();
        }

        return Storage::disk($legacyDisk)->exists($path)
            ? (string) Storage::disk($legacyDisk)->get($path)
            : null;
    }

    /**
     * @param  array<string, string>  $extraHeaders
     */
    public function streamResponse(
        ?string $path,
        ?Tenant $tenant = null,
        ?string $downloadFilename = null,
        array $extraHeaders = [],
        string $legacyDisk = 'local',
    ): StreamedResponse|BinaryFileResponse|null {
        if (! is_string($path) || $path === '') {
            return null;
        }

        if ($this->isDrivePath($path)) {
            $parsed = $this->parseDrivePath($path);
            if ($parsed === null) {
                return null;
            }

            $response = $this->withDriveAccess($parsed, $tenant, fn (DriveAccess $access) => $this->drive->download($access, $parsed['file_id']));
            if ($response === null) {
                return null;
            }

            $mime = $this->resolveMimeType($response->header('Content-Type'), $parsed['extension']);
            $headers = array_merge([
                'Content-Type' => $mime,
                'X-Content-Type-Options' => 'nosniff',
                'Content-Disposition' => $this->contentDisposition($downloadFilename),
            ], $extraHeaders);

            $contentLength = $response->header('Content-Length');
            if (is_string($contentLength) && ctype_digit($contentLength) && ! isset($headers['Content-Length'])) {
                $headers['Content-Length'] = $contentLength;
            }

            $psrBody = $response->toPsrResponse()->getBody();

            return response()->stream(static function () use ($psrBody): void {
                try {
                    while (! $psrBody->eof()) {
                        $chunk = $psrBody->read(self::STREAM_CHUNK_BYTES);
                        if ($chunk === '') {
                            break;
                        }
                        echo $chunk;
                        if (function_exists('flush')) {
                            flush();
                        }
                    }
                } finally {
                    $psrBody->close();
                }
            }, 200, $headers);
        }

        if (! Storage::disk($legacyDisk)->exists($path)) {
            return null;
        }

        return $downloadFilename !== null
            ? Storage::disk($legacyDisk)->download($path, $downloadFilename, $extraHeaders)
            : Storage::disk($legacyDisk)->response($path, null, $extraHeaders);
    }

    public function delete(?string $path, ?Tenant $tenant = null, string $legacyDisk = 'local'): void
    {
        if (! is_string($path) || $path === '') {
            return;
        }

        if ($this->isDrivePath($path)) {
            $parsed = $this->parseDrivePath($path);
            if ($parsed === null) {
                return;
            }

            try {
                $this->withDriveAccess($parsed, $tenant, fn (DriveAccess $access) => $this->drive->deleteFile($access, $parsed['file_id']));
            } catch (\Throwable $e) {
                Log::warning('Google Drive file delete failed', [
                    'file_id' => $parsed['file_id'],
                    'error' => $e->getMessage(),
                ]);
            }

            return;
        }

        if (Storage::disk($legacyDisk)->exists($path)) {
            Storage::disk($legacyDisk)->delete($path);
        }
    }

    /**
     * @param  array{kind: 'tenant'|'pool', account_id: string|null, tenant_slug: string, category: string, file_id: string, extension: string}  $parsed
     */
    private function withDriveAccess(array $parsed, ?Tenant $tenant, callable $callback): mixed
    {
        if ($parsed['kind'] === 'pool') {
            $access = $this->driveStorage->accessFor(['kind' => 'pool', 'account_id' => $parsed['account_id']]);

            return $callback($access);
        }

        if ($this->tenantContext->hasTenant() && ($tenant === null || $this->tenantContext->getTenantId() === $tenant->id)) {
            return $callback($this->driveStorage->tenantAccess());
        }

        $targetTenant = $tenant ?? Tenant::query()->where('slug', $parsed['tenant_slug'])->first();
        if (! $targetTenant) {
            throw new GoogleNotConnectedException('The academy owning this file no longer exists.');
        }

        return $this->tenantRunner->run($targetTenant, fn () => $callback($this->driveStorage->tenantAccess()));
    }

    /** @param  array{kind?: string, account_id?: string}  $storageRef */
    private function encodeDrivePath(array $storageRef, string $tenantSlug, string $category, string $fileId, string $ext): string
    {
        if (($storageRef['kind'] ?? 'tenant') === 'pool' && ! empty($storageRef['account_id'])) {
            return self::DRIVE_PREFIX.'pool/'.$storageRef['account_id'].'/'.$tenantSlug.'/'.$category.'/'.$fileId.'.'.$ext;
        }

        return self::DRIVE_PREFIX.'tenant/'.$tenantSlug.'/'.$category.'/'.$fileId.'.'.$ext;
    }

    private function recordPoolUsage(DriveAccess $access, int $size): void
    {
        if (! $access instanceof PoolDriveAccess) {
            return;
        }

        try {
            $access->account->increment('quota_usage_bytes', $size);
        } catch (\Throwable $e) {
            Log::warning('Pool Drive quota usage increment failed', [
                'account_id' => $access->account->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    private function sanitizeCategory(string $category): string
    {
        $clean = strtolower((string) preg_replace('/[^a-z0-9-]+/i', '-', $category));
        $clean = trim($clean, '-');

        return substr($clean !== '' ? $clean : 'file', 0, 32);
    }

    private function sanitizeExtension(string $ext): string
    {
        $clean = strtolower((string) preg_replace('/[^a-z0-9]+/i', '', $ext));

        return substr($clean !== '' ? $clean : 'bin', 0, 12);
    }

    private function sanitizeDriveName(string $name): string
    {
        $clean = (string) preg_replace('/[\x00-\x1F\x7F\/\\\\]+/', '_', basename($name));
        $clean = trim($clean);

        return mb_substr($clean !== '' ? $clean : 'file', 0, 120);
    }

    private function resolveMimeType(?string $header, string $ext): string
    {
        $normalized = is_string($header) ? trim($header) : '';
        $base = strtolower(trim(explode(';', $normalized)[0]));
        if ($base !== '' && $base !== 'application/octet-stream') {
            return $normalized;
        }

        return $this->mimeForExtension($ext) ?? 'application/octet-stream';
    }

    private function mimeForExtension(string $ext): ?string
    {
        return self::EXTENSION_MIME_MAP[strtolower($ext)] ?? null;
    }

    private function contentDisposition(?string $downloadFilename): string
    {
        if ($downloadFilename === null) {
            return 'inline';
        }

        $clean = trim((string) preg_replace('/[\x00-\x1F\x7F"\\\\\/]+/', '_', $downloadFilename));
        if ($clean === '') {
            $clean = 'download';
        }

        $ascii = (string) preg_replace('/[^\x20-\x7E]/', '_', $clean);
        if ($ascii === '' || trim($ascii, '_. ') === '') {
            $ext = pathinfo($clean, PATHINFO_EXTENSION);
            $ascii = $ext !== '' ? 'download.'.$ext : 'download';
        }

        return 'attachment; filename="'.$ascii.'"; filename*=UTF-8\'\''.rawurlencode($clean);
    }
}
