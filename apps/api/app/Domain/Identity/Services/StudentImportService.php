<?php

namespace App\Domain\Identity\Services;

use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Jobs\ImportStudentsCsv;
use App\Models\StudentImport;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantProfile;
use Illuminate\Http\UploadedFile;
use Throwable;

class StudentImportService
{
    public function __construct(
        protected UserManagementService $userService,
        protected TenantFileStorage $files,
    ) {}

    /**
     * Stores the uploaded CSV in Google Drive (or local test disk) and queues the import (R8-3).
     */
    public function importCsv(UploadedFile $file, TenantUser $creator): StudentImport
    {
        $import = StudentImport::create([
            'filename' => $file->getClientOriginalName(),
            'status' => 'queued',
            'results' => [],
            'created_by' => $creator->id,
        ]);

        $tenant = app(TenantContext::class)->getTenantOrFail();
        $tenantId = $tenant->id;
        $path = $this->files->uploadFile(
            $file,
            $tenant,
            'imports',
            "{$import->id}.csv",
            legacyDisk: 'local',
            legacyDir: "imports/{$tenantId}",
            legacyFilename: "{$import->id}.csv",
        );

        ImportStudentsCsv::dispatch($tenantId, $import->id, $path);

        return $import->fresh();
    }

    /**
     * Runs the import: one row failing never stops the others.
     */
    public function process(StudentImport $import, string $path): StudentImport
    {
        $import->update(['status' => 'processing']);
        $creator = TenantUser::find($import->created_by);
        $tenant = app(TenantContext::class)->getTenant();

        try {
            $content = $this->files->getContents($path, $tenant, legacyDisk: 'local');
            if ($content === null) {
                throw new \RuntimeException('Import CSV file could not be read.');
            }

            return $this->processRows($import, $content, $creator);
        } catch (Throwable $e) {
            $import->update(['status' => 'failed', 'results' => [['status' => 'failed', 'error' => $e->getMessage()]]]);

            return $import;
        } finally {
            $this->files->delete($path, $tenant, legacyDisk: 'local'); // contains personal data; not needed after import
        }
    }

    private function processRows(StudentImport $import, string $content, ?TenantUser $creator): StudentImport
    {
        // Strip UTF-8 BOM if present
        $content = preg_replace('/^\xEF\xBB\xBF/', '', $content);

        $lines = preg_split('/\r\n|\r|\n/', trim($content));
        if (empty($lines)) {
            $import->update(['status' => 'completed']);

            return $import;
        }

        // Parse header
        $headerLine = array_shift($lines);
        $delimiter = str_contains($headerLine, ';') ? ';' : ',';
        $headers = array_map(fn ($h) => strtolower(trim($h, " \t\n\r\0\x0B\"'")), str_getcsv($headerLine, $delimiter));

        $results = [];
        $successCount = 0;
        $failedCount = 0;
        $rowNumber = 1;

        foreach ($lines as $line) {
            $rowNumber++;
            if (empty(trim($line))) {
                continue;
            }

            $values = str_getcsv($line, $delimiter);
            $row = [];
            foreach ($headers as $index => $header) {
                $row[$header] = isset($values[$index]) ? trim($values[$index], " \t\n\r\0\x0B\"'") : null;
            }

            // Normalize column names
            $name = $row['name'] ?? $row['الاسم'] ?? null;
            $phone = $row['phone'] ?? $row['الهاتف'] ?? $row['الجوال'] ?? null;
            $email = $row['email'] ?? $row['البريد'] ?? null;
            $grade = $row['grade_level'] ?? $row['grade'] ?? $row['الصف'] ?? null;
            $parentName = $row['parent_name'] ?? $row['اسم_ولي_الأمر'] ?? null;
            $parentPhone = $row['parent_phone'] ?? $row['هاتف_ولي_الأمر'] ?? null;

            if (empty($name)) {
                $results[] = [
                    'row' => $rowNumber,
                    'status' => 'failed',
                    'error' => 'حقل الاسم مطلوب (Name is required).',
                ];
                $failedCount++;

                continue;
            }

            // OD-33 / ADR-012: required for school tenants, refused for content creators.
            $parentRequired = TenantProfile::parentRequired(TenantProfile::currentType());
            $parentError = match (true) {
                $parentRequired && (empty($parentName) || empty($parentPhone)) => 'بيانات ولي الأمر إلزامية (اسم ورقم هاتف ولي الأمر مطلوبان).',
                ! $parentRequired && (! empty($parentName) || ! empty($parentPhone)) => 'هذا الحساب لا يستخدم أولياء الأمور؛ احذف أعمدة ولي الأمر.',
                default => null,
            };
            if ($parentError !== null) {
                $results[] = [
                    'row' => $rowNumber,
                    'status' => 'failed',
                    'error' => $parentError,
                ];
                $failedCount++;

                continue;
            }

            try {
                $student = $this->userService->createStudent([
                    'name' => $name,
                    'phone' => $phone ?: null,
                    'email' => $email ?: null,
                    'grade_level' => $grade ?: null,
                    'parent_name' => $parentName ?: null,
                    'parent_phone' => $parentPhone ?: null,
                ], $creator);

                $results[] = [
                    'row' => $rowNumber,
                    'status' => 'success',
                    'student_id' => $student->id,
                    'student_code' => $student->student_code,
                    'name' => $student->user->name,
                ];
                $successCount++;
            } catch (\Exception $e) {
                $results[] = [
                    'row' => $rowNumber,
                    'status' => 'failed',
                    'error' => $e->getMessage(),
                ];
                $failedCount++;
            }
        }

        $import->update([
            'total_rows' => $successCount + $failedCount,
            'processed_rows' => $successCount + $failedCount,
            'successful_rows' => $successCount,
            'failed_rows' => $failedCount,
            'status' => 'completed',
            'results' => $results,
        ]);

        return $import;
    }
}
