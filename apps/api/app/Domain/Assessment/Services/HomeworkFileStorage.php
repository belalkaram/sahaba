<?php

namespace App\Domain\Assessment\Services;

use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Tenancy\TenantContext;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use League\Flysystem\FilesystemException;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Files students attach to homework: on the private disk, inside the academy's own folder (`tenants/{slug}/`), so
 * TenantRemovalService deletes them with it. Only served through a controller that checks who is asking.
 */
class HomeworkFileStorage
{
    public const DISK = 'local';

    public function __construct(private readonly TenantContext $context) {}

    /** The stored path, or null when the file could not be written. */
    public function store(UploadedFile $file, Assignment $assignment, string $extension): ?string
    {
        try {
            return $file->storeAs($this->folder().$assignment->id, Str::uuid().'.'.$extension, self::DISK) ?: null;
        } catch (FilesystemException $e) {
            report($e); // a folder that cannot be created is thrown even when the disk does not throw

            return null;
        }
    }

    /** Null when there is no file, or its path is outside this academy's folder. */
    public function download(AssignmentSubmission $submission): ?StreamedResponse
    {
        $path = (string) $submission->file_path;
        $disk = Storage::disk(self::DISK);

        if (! str_starts_with($path, $this->folder()) || str_contains($path, '..') || ! $disk->exists($path)) {
            return null;
        }

        return $disk->download($path, $submission->file_name ?: 'submission-file', [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function folder(): string
    {
        $tenant = $this->context->getTenant() ?? throw new RuntimeException('Homework files need a tenant.');

        return 'tenants/'.$tenant->slug.'/assignments/';
    }
}
