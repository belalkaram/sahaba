<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Support\ApiResponse;
use App\Support\Audit\AuditCatalog;
use App\Support\Audit\AuditPresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AuditLogController extends Controller
{
    /**
     * List centralized audit logs with filtering.
     */
    public function index(Request $request, AuditPresenter $presenter): JsonResponse
    {
        $query = AuditLog::query()->orderBy('created_at', 'desc');

        if ($request->filled('tenant_id')) {
            $query->where('tenant_id', $request->query('tenant_id'));
        }

        $filters = $request->validate([
            'group' => ['nullable', 'string', Rule::in(array_keys(AuditCatalog::GROUPS))],
            'from' => 'nullable|date_format:Y-m-d',
            'to' => 'nullable|date_format:Y-m-d',
        ]);
        $presenter->filter($query, $filters);

        if ($request->filled('action')) {
            $query->where('action', $request->query('action'));
        }

        if ($request->filled('actor_id')) {
            $query->where('actor_id', $request->query('actor_id'));
        }

        if ($request->filled('actor_type')) {
            $query->where('actor_type', $request->query('actor_type'));
        }

        $perPage = min((int) $request->query('per_page', 25), 100);
        $logs = $query->paginate($perPage);

        return ApiResponse::success([
            'audit_logs' => $presenter->present($logs->items(), inTenant: false),
            'groups' => collect(AuditCatalog::GROUPS)->map(fn (string $label, string $key) => ['key' => $key, 'label' => $label])->values(),
            'pagination' => [
                'current_page' => $logs->currentPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
                'last_page' => $logs->lastPage(),
            ],
        ]);
    }
}
