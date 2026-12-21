<?php

namespace App\Http\Controllers\Api;

use App\Domain\Communication\AnnouncementService;
use App\Domain\Communication\NotificationCatalog;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class NotificationController extends Controller
{
    /**
     * List user's notifications.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $notifications = $user->notifications()->paginate(15);
        $unreadCount = $user->unreadNotifications()->count();

        return ApiResponse::success([
            'notifications' => $notifications->items(),
            'meta' => [
                'current_page' => $notifications->currentPage(),
                'last_page' => $notifications->lastPage(),
                'total' => $notifications->total(),
                'unread_count' => $unreadCount,
            ],
        ]);
    }

    /**
     * Unread count of the signed-in user's own notifications in the current tenant (PERF-06).
     * One COUNT query; the bell polls this instead of a full notifications page.
     */
    public function unreadCount(Request $request): JsonResponse
    {
        return ApiResponse::success([
            'unread_count' => $request->user()->unreadNotifications()->count(),
        ]);
    }

    /**
     * The user's unread "somebody signed up" notifications, newest first: what the wide pop-up shows.
     */
    public function signUps(Request $request): JsonResponse
    {
        $items = $request->user()->unreadNotifications()
            // `data` is a text column, so match the encoded event instead of a JSON path.
            ->where('data', 'like', '%"event":"'.NotificationCatalog::STUDENT_SIGNED_UP.'"%')
            ->limit(20)
            ->get();

        return ApiResponse::success(['notifications' => $items]);
    }

    /**
     * Mark a specific notification as read.
     */
    public function markAsRead(Request $request, string $id): JsonResponse
    {
        $user = $request->user();

        $notification = $user->notifications()->where('id', $id)->first();

        if (! $notification) {
            return ApiResponse::error('NOTIFICATION_NOT_FOUND', 'Notification not found.', Response::HTTP_NOT_FOUND);
        }

        $notification->markAsRead();
        // OD-37: reading a bell announcement counts as seeing it.
        app(AnnouncementService::class)->markBellRead($user, $notification->data['dedupe_key'] ?? null);

        return ApiResponse::success([
            'message' => 'Notification marked as read.',
        ]);
    }

    /**
     * Mark all unread notifications as read.
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        $user = $request->user();
        $announcements = app(AnnouncementService::class);
        foreach ($user->unreadNotifications()->get(['id', 'data']) as $unread) {
            $announcements->markBellRead($user, $unread->data['dedupe_key'] ?? null);
        }
        $user->unreadNotifications()->update(['read_at' => now()]);

        return ApiResponse::success([
            'message' => 'All notifications marked as read.',
        ]);
    }
}
