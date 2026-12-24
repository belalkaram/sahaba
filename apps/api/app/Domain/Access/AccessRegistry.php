<?php

namespace App\Domain\Access;

/** DAC-3: reads config/access_registry.php. No database. */
final class AccessRegistry
{
    /** @return array<string, array<string, mixed>> */
    public static function pages(): array
    {
        return config('access_registry.pages', []);
    }

    /** @return array<string, mixed>|null */
    public static function page(string $key): ?array
    {
        return self::pages()[$key] ?? null;
    }

    /** @return array{pages?: list<string>, exempt?: string}|null null = the route is in no list */
    public static function route(?string $name): ?array
    {
        return $name === null ? null : (config('access_registry.routes', [])[$name] ?? null);
    }

    /** @return list<string> pages that stop when $key stops: its children and those that require it */
    public static function directDependents(string $key): array
    {
        $found = [];
        foreach (self::pages() as $candidate => $page) {
            if (($page['parent'] ?? null) === $key || in_array($key, $page['requires'] ?? [], true)) {
                $found[] = $candidate;
            }
        }

        return $found;
    }

    /** @return list<string> pages a role or a person's settings may hide */
    public static function hideable(): array
    {
        return array_keys(array_filter(self::pages(), fn (array $page) => ! $page['locked'] && array_intersect($page['portals'], ['admin', 'staff', 'student', 'parent']) !== []));
    }

    /** A person moves inside one of these; admin and staff share their pages. */
    public static function portalOf(string $userType): array
    {
        return match ($userType) {
            'student' => ['student'],
            'parent' => ['parent'],
            default => ['admin', 'staff'],
        };
    }
}
