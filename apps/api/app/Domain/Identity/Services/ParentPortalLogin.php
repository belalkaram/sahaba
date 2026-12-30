<?php

namespace App\Domain\Identity\Services;

use App\Models\ParentProfile;
use App\Models\TenantUser;
use App\Support\Saudi\SaudiRules;

/**
 * ADR-013: finds the parent account from the parent's mobile plus the mobile or code of one linked child.
 * Those are not secrets, so only an account that is purely a parent qualifies: never staff, students or extra roles.
 */
class ParentPortalLogin
{
    public function resolve(string $parentPhone, string $childIdentifier): ?TenantUser
    {
        $parentForms = self::phoneForms($parentPhone);
        $childForms = self::phoneForms($childIdentifier);
        // The parent's own number twice proves no knowledge of a child.
        if ($parentForms === [] || array_intersect($parentForms, $childForms) !== []) {
            return null;
        }

        return TenantUser::with(['roles', 'student', 'staff', 'parentProfile'])
            ->whereHas('parentProfile')
            ->whereRaw(self::phoneIn('phone', $parentForms), $parentForms)
            ->get()
            ->first(fn (TenantUser $user) => $this->isOnlyParent($user) && $this->hasChild($user->parentProfile, $childIdentifier, $childForms));
    }

    /** Same number, same key: the rate limiter must not be bypassed by writing the number differently. */
    public static function limiterKey(string $value): string
    {
        return self::phoneForms($value)[0] ?? mb_strtoupper(SaudiRules::normalizeDigits($value));
    }

    private function isOnlyParent(TenantUser $user): bool
    {
        return $user->isActive()
            && ! $user->student
            && ! $user->staff
            && $user->roles->every(fn ($role) => $role->name === 'parent');
    }

    /** @param  list<string>  $childForms */
    private function hasChild(ParentProfile $parent, string $identifier, array $childForms): bool
    {
        return $parent->students()
            ->where(function ($query) use ($identifier, $childForms) {
                // Spaces and invisible marks go, the dash of "STU-…" stays.
                $code = mb_strtoupper(preg_replace('/[\s\x{200B}-\x{200F}\x{202A}-\x{202E}]/u', '', $identifier) ?? '');
                $query->whereRaw('upper(students.student_code) = ?', [$code]);
                if ($childForms !== []) {
                    $query->orWhereHas('user', fn ($user) => $user->whereRaw(self::phoneIn('phone', $childForms), $childForms));
                }
            })
            ->exists();
    }

    /**
     * The digit strings one number may be stored as (numbers added by an administrator are stored as typed).
     *
     * @return list<string>
     */
    private static function phoneForms(string $value): array
    {
        $mobile = SaudiRules::normalizeMobile($value);
        if ($mobile !== null) {
            $local = substr($mobile, 1);
            $code = str_starts_with($mobile, '05') ? '966' : '20';

            return [$mobile, $local, $code.$local, '00'.$code.$local, $code.'0'.$local];
        }

        $typed = SaudiRules::normalizeDigits($value);
        if (preg_match('/^\+?[\d()]{8,20}$/', $typed) !== 1) {
            return [];
        }
        $digits = preg_replace('/\D/', '', $typed);
        $digits = str_starts_with($digits, '00') ? substr($digits, 2) : $digits;

        return strlen($digits) >= 8 ? [$digits, '00'.$digits] : [];
    }

    /** @param  list<string>  $forms */
    private static function phoneIn(string $column, array $forms): string
    {
        return "regexp_replace({$column}, '[^0-9]', '', 'g') in (".implode(', ', array_fill(0, count($forms), '?')).')';
    }
}
