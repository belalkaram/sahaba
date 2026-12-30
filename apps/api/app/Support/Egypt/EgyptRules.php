<?php

namespace App\Support\Egypt;

/**
 * Egyptian-market input rules (ADR-015): mobile numbers, national ID, governorates and school stages.
 * Region keys start with `eg_`, which is how a stored registration is known to be Egyptian.
 */
final class EgyptRules
{
    public const REGIONS = [
        'eg_cairo' => 'القاهرة',
        'eg_giza' => 'الجيزة',
        'eg_alexandria' => 'الإسكندرية',
        'eg_qalyubia' => 'القليوبية',
        'eg_port_said' => 'بورسعيد',
        'eg_suez' => 'السويس',
        'eg_ismailia' => 'الإسماعيلية',
        'eg_dakahlia' => 'الدقهلية',
        'eg_sharqia' => 'الشرقية',
        'eg_gharbia' => 'الغربية',
        'eg_monufia' => 'المنوفية',
        'eg_beheira' => 'البحيرة',
        'eg_kafr_el_sheikh' => 'كفر الشيخ',
        'eg_damietta' => 'دمياط',
        'eg_fayoum' => 'الفيوم',
        'eg_beni_suef' => 'بني سويف',
        'eg_minya' => 'المنيا',
        'eg_asyut' => 'أسيوط',
        'eg_sohag' => 'سوهاج',
        'eg_qena' => 'قنا',
        'eg_luxor' => 'الأقصر',
        'eg_aswan' => 'أسوان',
        'eg_red_sea' => 'البحر الأحمر',
        'eg_new_valley' => 'الوادي الجديد',
        'eg_matrouh' => 'مطروح',
        'eg_north_sinai' => 'شمال سيناء',
        'eg_south_sinai' => 'جنوب سيناء',
    ];

    /** Same stage keys and grade counts as Saudi; only the names differ (إعدادي for «المتوسط»). */
    public const STAGES = [
        'primary' => ['label' => 'الابتدائي', 'name' => 'المرحلة الابتدائية', 'grades' => 6],
        'intermediate' => ['label' => 'الإعدادي', 'name' => 'المرحلة الإعدادية', 'grades' => 3],
        'secondary' => ['label' => 'الثانوي', 'name' => 'المرحلة الثانوية', 'grades' => 3],
    ];

    public static function isRegion(?string $region): bool
    {
        return str_starts_with((string) $region, 'eg_');
    }

    /**
     * Canonical Egyptian mobile: 01XXXXXXXXX, from 01…, 201…, +201…, 00201…. `$digits` is already normalized.
     */
    public static function normalizeMobile(string $digits): ?string
    {
        $digits = ltrim($digits, '+');
        if (str_starts_with($digits, '0020')) {
            $digits = substr($digits, 4);
        } elseif (str_starts_with($digits, '20')) {
            $digits = substr($digits, 2);
        }
        if (str_starts_with($digits, '0')) {
            $digits = substr($digits, 1);
        }

        return preg_match('/^1[0125]\d{8}$/', $digits) === 1 ? '0'.$digits : null;
    }

    /** 14 digits: century (2 = 19xx, 3 = 20xx), birth date YYMMDD, then governorate, serial and check digit. */
    public static function isValidNationalId(string $digits): bool
    {
        if (preg_match('/^([23])(\d{2})(\d{2})(\d{2})\d{7}$/', $digits, $m) !== 1) {
            return false;
        }

        return checkdate((int) $m[3], (int) $m[4], ($m[1] === '2' ? 1900 : 2000) + (int) $m[2]);
    }
}
