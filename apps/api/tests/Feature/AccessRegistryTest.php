<?php

namespace Tests\Feature;

use App\Console\Commands\ExportAccessRegistry;
use App\Domain\Access\AccessRegistry;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/** DAC-3: the registry is complete, consistent, free of cycles, and equal to the web's copy. */
class AccessRegistryTest extends TestCase
{
    public function test_every_route_behind_sign_in_is_mapped_and_nothing_else_is(): void
    {
        $gated = [];
        foreach (Route::getRoutes() as $route) {
            $middleware = $route->gatherMiddleware();
            if (array_intersect(['tenant.auth', 'platform.auth'], $middleware) !== []) {
                $this->assertContains('access.gate', $middleware, (string) $route->getName());
                $gated[] = $route->getName();
            }
        }
        $listed = array_keys(config('access_registry.routes'));
        $this->assertSame([], array_values(array_diff($gated, $listed)), 'routes missing from config/access_registry.php');
        $this->assertSame([], array_values(array_diff($listed, $gated)), 'registry entries without a route');
    }

    public function test_references_point_to_real_pages_modules_and_permissions(): void
    {
        $pages = AccessRegistry::pages();
        $permissions = array_keys(config('authorization.permissions'));
        foreach ($pages as $key => $page) {
            $refs = [...array_filter([$page['parent'] ?? null, $page['redirect'] ?? null]), ...($page['requires'] ?? []), ...array_merge([], ...($page['requires_any'] ?? [])), ...($page['enhances'] ?? [])];
            $this->assertSame([], array_diff($refs, array_keys($pages)), $key);
            $this->assertSame([], array_diff([...($page['view'] ?? []), ...array_merge([], ...array_values($page['actions'] ?? []))], in_array('platform', $page['portals'], true) ? array_keys(config('platform_authorization.permissions')) : $permissions), $key);
            if ($page['module'] !== null) {
                $this->assertArrayHasKey($page['module'], config('authorization.modules'), $key);
            }
        }
        foreach (config('access_registry.routes') as $name => $route) {
            $this->assertTrue(isset($route['exempt']) || $route['pages'] !== [], $name);
            $this->assertSame([], array_diff($route['pages'] ?? [], array_keys($pages)), $name);
        }
        foreach (Route::getRoutes() as $route) {
            foreach ($route->gatherMiddleware() as $m) {
                if (is_string($m) && str_starts_with($m, 'access.gate:')) {
                    $this->assertArrayHasKey(substr($m, 12), $pages);
                }
            }
        }
    }

    public function test_dependencies_have_no_cycle(): void
    {
        $visit = function (string $key, array $path) use (&$visit) {
            $this->assertNotContains($key, $path, implode(' > ', [...$path, $key]));
            $page = AccessRegistry::page($key);
            foreach ([...array_filter([$page['parent'] ?? null]), ...($page['requires'] ?? []), ...array_merge([], ...($page['requires_any'] ?? []))] as $next) {
                $visit($next, [...$path, $key]);
            }
        };
        foreach (array_keys(AccessRegistry::pages()) as $key) {
            $visit($key, []);
        }
    }

    public function test_the_ways_in_can_never_be_closed(): void
    {
        foreach (['public.login', 'public.parent_login', 'public.forgot_password', 'public.privacy', 'public.terms', 'admin.dashboard', 'admin.roles', 'staff.dashboard',
            'staff.profile', 'student.dashboard', 'student.profile', 'parent.dashboard', 'platform.login', 'platform.dashboard', 'platform.access'] as $key) {
            $this->assertTrue(AccessRegistry::page($key)['locked'], $key);
        }
    }

    public function test_the_web_copy_is_up_to_date(): void
    {
        $this->assertSame(str_replace("\r\n", "\n", ExportAccessRegistry::render()), str_replace("\r\n", "\n", (string) file_get_contents(ExportAccessRegistry::path())), 'run: php artisan lms:access:export');
    }

    /** Every page.tsx of the web app is in the registry, and the registry names no page that does not exist. */
    public function test_every_web_page_is_registered(): void
    {
        $root = base_path('../web/src/app');
        $found = [];
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($root, \FilesystemIterator::SKIP_DOTS)) as $file) {
            if ($file->getFilename() === 'page.tsx') {
                $path = str_replace('\\', '/', substr($file->getPath(), strlen($root)));
                $found[] = preg_replace('#/\([^)]+\)#', '', $path) ?: '/';
            }
        }
        $this->assertEqualsCanonicalizing(array_unique($found), array_column(AccessRegistry::pages(), 'path'));
    }
}
