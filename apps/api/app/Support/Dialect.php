<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Geo-IP dialect resolver and Saudi <-> Egyptian Arabic localizer.
 *
 * Egyptian IPs receive Egyptian Arabic ('eg'); all other IPs receive Saudi Arabic ('sa').
 */
class Dialect
{
    public const SAUDI = 'sa';

    public const EGYPTIAN = 'eg';

    private static string $current = self::SAUDI;

    /**
     * Ordered Saudi-to-Egyptian phrase & word replacements (longest phrases first).
     *
     * @var array<string, string>
     */
    private const SA_TO_EG = [
        // Longer phrases first
        'الخدمة مو متاحة الحين' => 'الخدمة مش متاحة دلوقتي',
        'للحين ما تفعّل' => 'لسه ما اتفعّلش',
        'ما فيه مؤسسات مربوطة' => 'مفيش مؤسسات مربوطة',
        'ما فيه طلبات هنا' => 'مفيش طلبات هنا',
        'ما فيه بيانات للحين' => 'مفيش بيانات لسه',
        'ما فيه بيانات' => 'مفيش بيانات',
        'للحين ما فيه شي هنا' => 'لسه مفيش حاجة هنا',
        'ما فيه شي نعرضه' => 'مفيش حاجة نعرضها',
        'ما فيه شي' => 'مفيش حاجة',
        'ما فيه' => 'مفيش',
        'ما عندك صلاحية تشوف هذي البيانات' => 'معندكش صلاحية تشوف البيانات دي',
        'ما عندك صلاحية تسوّي هذا الشي' => 'معندكش صلاحية تعمل الحاجة دي',
        'ما عندك صلاحية' => 'معندكش صلاحية',
        'ما قدرنا نوافق على طلبك' => 'مقدرناش نوافق على طلبك',
        'ما قدرنا نحفظ القرار' => 'مقدرناش نحفظ القرار',
        'ما قدرنا نرسل الطلب' => 'مقدرناش نبعت الطلب',
        'ما قدرنا' => 'مقدرناش',
        'تم إنشاء المؤسسة' => 'اتعملت المؤسسة',
        'تم إنشاء مؤسسة' => 'اتعملت مؤسسة',
        'تم إنشاء مؤسستك' => 'اتعملت مؤسستك',
        'كلمة المرور اللي اخترتها' => 'الباسورد اللي اخترته',
        'مو متاحة الحين' => 'مش متاحة دلوقتي',
        'مو متاح للحين' => 'مش متاح لسه',
        'مو متاح' => 'مش متاح',
        'مو صحيح' => 'مش صحيح',
        'مو طالب ولا كادر ولا ولي أمر' => 'مش طالب ولا كادر ولا ولي أمر',
        'مو مضاف هنا' => 'مش مضاف هنا',
        'مو مساعد' => 'مش مساعد',
        'مو بس' => 'مش بس',
        'مو المنصة' => 'مش المنصة',
        'عند هذي الجهة للحين' => 'عند الجهة دي لسه',
        'ما بدأ للحين' => 'لسه ما بدأش',
        'ما بدأ' => 'لسه ما بدأش',
        'ما وصلت لدرجة النجاح' => 'موصلتش لدرجة النجاح',
        'تقدر تدخل الحين' => 'تقدر تدخل دلوقتي',
        'تقدر تسجّل دخولك الحين' => 'تقدر تسجل دخولك دلوقتي',
        'تقدر تتابع حالته' => 'تقدر تتابع حالته',
        'بنرسل لك إيميل' => 'هنبعتلك إيميل',
        'وبنرسل لك رمز' => 'وهنبعتلك كود',
        'أرسلنا رمز' => 'بعتنا كود',
        'أرسل الرمز' => 'ابعت الكود',
        'رقم ثاني' => 'رقم تاني',
        'مرة ثانية' => 'مرة تانية',
        'بعد شوي' => 'بعد شوية',
        'وش أخبارك' => 'إيه أخبارك',
        'عساك طيّب' => 'يا رب تكون بخير',
        'يا هلا والله' => 'أهلاً بيك',
        'حيّاك الله' => 'أهلاً وسهلاً بيك',
        'وش يعني' => 'يعني إيه',
        'وش صار' => 'إيه اللي حصل',
        'وش' => 'إيه',
        'تبي تحذف' => 'عاوز تحذف',
        'تبي تزوّد' => 'عاوز تزود',
        'تبي' => 'عاوز',
        'يبي' => 'عاوز',
        'انرسل الطلب' => 'اترسل الطلب',
        'انرفض الطلب' => 'اترفض الطلب',
        'انرفض' => 'اترفض',
        'التغت' => 'اتلغت',
        'بتطلع هنا' => 'بتظهر هنا',
        'يطلع هنا' => 'بيظهر هنا',
        'هذا الرقم مستخدم في أكثر من حساب' => 'الرقم ده مستخدم في أكتر من حساب',
        'هذا الحساب' => 'الحساب ده',
        'هذا الطلب' => 'الطلب ده',
        'هذا المعرّف' => 'المعرّف ده',
        'هذا الشي' => 'الحاجة دي',
        'هذي الجهة' => 'الجهة دي',
        'هذي البيانات' => 'البيانات دي',
        'هذي' => 'دي',
        'هذا' => 'ده',
        'الحين' => 'دلوقتي',
        'للحين' => 'لسه',
        'فيه دعوة' => 'في دعوة',
        'تقدر تختار مساعدين بس' => 'تقدر تختار مساعدين بس',
        'تقدر تضيف مساعدين بس' => 'تقدر تضيف مساعدين بس',
        'يحتاج رقم جوال سعودي صحيح' => 'محتاج رقم جوال سعودي صحيح',
        'عشان كذا' => 'عشان كده',
        'حياك' => 'أهلاً بيك',
        'أبشر' => 'حاضر',
    ];

    public static function setCurrent(string $dialect): void
    {
        self::$current = $dialect === self::EGYPTIAN ? self::EGYPTIAN : self::SAUDI;
    }

    public static function current(): string
    {
        return self::$current;
    }

    public static function isEgyptian(): bool
    {
        return self::$current === self::EGYPTIAN;
    }

    /**
     * Resolve dialect from explicit override, proxy country headers, or cached Geo-IP lookup.
     */
    public static function resolve(Request $request): string
    {
        $override = strtolower((string) ($request->header('X-Dialect') ?: $request->query('dialect', '')));
        if (in_array($override, [self::EGYPTIAN, self::SAUDI], true)) {
            return $override;
        }

        $country = strtoupper((string) (
            $request->header('CF-IPCountry')
            ?: $request->header('X-Country-Code')
            ?: $request->header('CloudFront-Viewer-Country')
            ?: ''
        ));

        if ($country !== '' && $country !== 'XX' && $country !== 'T1') {
            return $country === 'EG' ? self::EGYPTIAN : self::SAUDI;
        }

        $ip = $request->ip();
        if (! $ip || ! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return self::SAUDI;
        }

        $detected = self::lookupCountryByIp($ip);

        return $detected === 'EG' ? self::EGYPTIAN : self::SAUDI;
    }

    public static function localize(string $text): string
    {
        if (! self::isEgyptian() || $text === '') {
            return $text;
        }

        return self::saToEg($text);
    }

    public static function saToEg(string $text): string
    {
        return strtr($text, self::SA_TO_EG);
    }

    private static function lookupCountryByIp(string $ip): string
    {
        try {
            return (string) Cache::remember("geoip:country:{$ip}", now()->addHours(24), static function () use ($ip): string {
                $response = Http::timeout(1.5)->acceptJson()->get("http://ip-api.com/json/{$ip}", [
                    'fields' => 'status,countryCode',
                ]);
                if ($response->successful() && $response->json('status') === 'success') {
                    return strtoupper((string) $response->json('countryCode', 'SA'));
                }

                return 'SA';
            });
        } catch (\Throwable) {
            return 'SA';
        }
    }
}
