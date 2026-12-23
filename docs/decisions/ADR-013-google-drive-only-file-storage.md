# ADR-013 — Google Drive-Only Storage for All Uploaded and Generated Files

**Status:** Accepted  
**Date:** 2026-12-23  
**Related:** ADR-008 (tenant Google connection), ADR-009 (platform Drive storage pool), `TenantFileStorage`, `GoogleDriveClient`

## Context

Under ADR-008 and ADR-009, only video uploads went directly to Google Drive. Every other file — lesson materials (up to 100 MB), student assignment submissions, course covers, teacher photos, question/model-answer images, academy logos, student payment proofs, capacity request proofs, platform invoice proofs, queued student CSV imports, and generated CSV reports — was still written to the local server disk (`storage/app/private` via `local` or the previously undefined `tenant_private` disk).

The owner explicitly directed that **all** file uploads must go exclusively to Google Drive with **zero** files stored on the application server disk.

## Decision

1. **Default driver (`UPLOADS_DRIVER=google_drive`):**
   - `config('filesystems.uploads_driver')` defaults to `'google_drive'`.
   - Only an explicit `UPLOADS_DRIVER=local` (set strictly in `apps/api/phpunit.xml` so legacy `Storage::fake('local')` / `Storage::fake('tenant_private')` feature tests keep passing in CI) enables local disk writes.
   - `tenant_private` is also registered in `config/filesystems.php` pointing at `storage_path('app/private')` for legacy read-only compatibility and test runs.

2. **Unified storage facade (`TenantFileStorage`):**
   - Reuses `DriveStorage`: if the academy has its own connected Google account (ADR-008), files go there; otherwise they go to the Platform Drive Storage Pool (ADR-009).
   - Small payloads and files up to `5 MiB` (`GoogleDriveClient::MULTIPART_MAX_BYTES`) use `uploadType=multipart`.
   - Larger files stream via `uploadType=resumable` in `8 MiB` chunks (`GoogleDriveClient::CHUNK_BYTES`).
   - Encodes Drive references into existing `varchar(255)` path columns (no database migration required):
     - Tenant Drive: `gdrive://tenant/{tenantSlug}/{category}/{fileId}.{ext}`
     - Platform Pool Drive: `gdrive://pool/{accountUuid}/{tenantSlug}/{category}/{fileId}.{ext}`
   - Preserves `pathinfo` extension semantics via `TenantFileStorage::extension()`, cache-busting hashes (`md5($path)`), and strict tenant/category ownership checks via `isOwnedDrivePath()`.

3. **Fail-closed error handling:**
   - When `UPLOADS_DRIVER=google_drive` and neither the tenant nor the Platform Drive Pool has a usable connected account, uploads fail closed with HTTP `409 GOOGLE_NOT_CONNECTED` and write **zero** bytes to local disk.
   - Pool capacity exhaustion returns `409 STORAGE_FULL`; Drive timeouts return `504 PROVIDER_TIMEOUT`; Drive errors return `502 PROVIDER_ERROR`.
   - Registered globally in `apps/api/bootstrap/app.php` (most-specific exception first because all Drive exceptions extend `ProviderException`).

4. **Strict privacy (no public Drive links):**
   - `TenantFileStorage` and `GoogleDriveClient::uploadContents` / `uploadFile` never call `shareAnyoneWithLink()`.
   - All files stay private on Google Drive and are streamed/proxied (`?alt=media` with Guzzle streaming) through existing authenticated and authorized API controllers (preserving `ContentAccessPolicy`, `PaymentReviewScope`, `ScopeResolver`, and public opt-in visibility checks).
   - `PlatformCapacityController::proof()` and `PlatformPlanController::proof()` resolve the owning `Tenant` before streaming tenant-owned Drive proofs.
   - `PaymentRequestController::store()` performs a fast non-locking pending check and uploads proofs **outside** the PostgreSQL `lockForUpdate()` transaction, deleting orphan Drive files if the transaction rejects or fails.

5. **Migrated call sites (all 12 backend services/controllers):**
   - `ProfileImageService` (covers `ProfileImageController`, `QuestionMediaController`, `TenantCurrentController`, `PublicAcademyController`)
   - `LessonMaterialController`
   - `AssignmentController`
   - `PaymentRequestController` & `PlatformPaymentController`
   - `CapacityController` & `PlatformCapacityController`
   - `TenantPlanController` & `PlatformPlanController`
   - `StudentImportService` (reads from Drive during queued import and deletes from Drive in `finally`)
   - `ReportGenerationService` & `ReportController`

6. **Legacy read compatibility:**
   - Existing pre-migration paths that do not start with `gdrive://` can still be streamed/deleted from the legacy local disk if present, while all **new** writes in default mode go strictly to Google Drive.

## Production Requirement

Before enabling live user uploads in production:
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` must be configured on the API server.
- At least one Google Drive account must be connected in **Platform Storage** (`/platform/storage`) — or each academy must connect its own Google account in `/admin/integrations`.
- Otherwise, uploads refuse cleanly with `409 GOOGLE_NOT_CONNECTED` without touching the server disk.

## Verification

- `apps/api/tests/Unit/TenantFileStorageTest.php` (DB-free, runs locally on PHPUnit via `Http::fake()` and `Storage::fake('local')`).
- `apps/api/tests/Feature/DriveOnlyUploadsTest.php` (PostgreSQL CI end-to-end test covering every upload/download/delete endpoint with `UPLOADS_DRIVER=google_drive`).
