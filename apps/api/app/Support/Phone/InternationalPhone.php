<?php

namespace App\Support\Phone;

/**
 * International mobile numbers for adult learners (ADR-012 §3): stored in E.164 (`+` and 8–15 digits).
 * Arabic-Indic digits, spaces, dashes, dots and brackets are accepted on input; a leading `00` counts as `+`.
 */
final class InternationalPhone
{
    public static function normalize(?string $input): ?string
    {
        if ($input === null) {
            return null;
        }

        $value = strtr(trim($input), [
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
            '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
            '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        ]);
        $value = preg_replace('/[\s\-\.\(\)]/u', '', $value) ?? '';

        if (str_starts_with($value, '00')) {
            $value = '+'.substr($value, 2);
        }

        // E.164: country code cannot start with 0; 8–15 digits in total.
        return preg_match('/^\+[1-9]\d{7,14}$/', $value) === 1 ? $value : null;
    }
}
