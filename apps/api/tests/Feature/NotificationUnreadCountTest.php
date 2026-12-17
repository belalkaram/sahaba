<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

class UnreadCountTestNotification extends Notification
{
    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        return ['title' => 'Test', 'message' => 'Unread count test.'];
    }
}

/** PERF-06: GET /notifications/unread-count — own unread notifications in the current tenant only. */
class NotificationUnreadCountTest extends TestCase
{
    use RefreshDatabase;

    private function makeTenant(): string
    {
        $slug = 'unread-'.strtolower(Str::random(6));
        $tenant = Tenant::create(['name' => 'Unread School', 'slug' => $slug, 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$slug, 'status' => 'ready']);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        app(TenantContext::class)->setTenant($tenant);
        $db->configureConnection($tenant);
        app(RoleSynchronizer::class)->sync();

        return $slug;
    }

    /** @return array{0: TenantUser, 1: string} */
    private function makeUser(string $tag): array
    {
        $user = TenantUser::create([
            'name' => "User $tag",
            'email' => "$tag@unread.test",
            'password' => bcrypt('x'),
            'type' => 'student',
            'status' => 'active',
        ]);

        return [$user, TenantToken::createTokenFor($user)['plainTextToken']];
    }

    private function countAs(string $token, string $slug)
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.$token, 'X-Tenant-Slug' => $slug])
            ->getJson('/api/v1/notifications/unread-count');
    }

    public function test_counts_only_the_current_users_unread_notifications(): void
    {
        $slug = $this->makeTenant();
        [$me, $token] = $this->makeUser('me');
        [$other] = $this->makeUser('other');

        $me->notify(new UnreadCountTestNotification);
        $me->notify(new UnreadCountTestNotification);
        $me->notify(new UnreadCountTestNotification);
        $me->notifications()->latest()->first()->markAsRead();
        $other->notify(new UnreadCountTestNotification);
        $other->notify(new UnreadCountTestNotification);

        $this->countAs($token, $slug)
            ->assertOk()
            ->assertJsonPath('data.unread_count', 2)
            ->assertJsonMissingPath('data.notifications');
    }

    public function test_zero_when_nothing_is_unread(): void
    {
        $slug = $this->makeTenant();
        [, $token] = $this->makeUser('empty');

        $this->countAs($token, $slug)->assertOk()->assertJsonPath('data.unread_count', 0);
    }

    public function test_unauthenticated_request_is_rejected(): void
    {
        $slug = $this->makeTenant();

        $this->withHeaders(['X-Tenant-Slug' => $slug])->getJson('/api/v1/notifications/unread-count')->assertUnauthorized();
    }

    public function test_other_tenants_notifications_are_not_counted_and_its_token_is_rejected(): void
    {
        $firstSlug = $this->makeTenant();
        [$firstUser, $firstToken] = $this->makeUser('first');
        $firstUser->notify(new UnreadCountTestNotification);

        $secondSlug = $this->makeTenant();
        [$secondUser, $secondToken] = $this->makeUser('second');
        $secondUser->notify(new UnreadCountTestNotification);
        $secondUser->notify(new UnreadCountTestNotification);

        // A token from the first tenant does not work against the second.
        $this->countAs($firstToken, $secondSlug)->assertUnauthorized();

        // Each tenant counts only its own rows.
        $this->countAs($secondToken, $secondSlug)->assertOk()->assertJsonPath('data.unread_count', 2);
        $this->countAs($firstToken, $firstSlug)->assertOk()->assertJsonPath('data.unread_count', 1);
    }
}
