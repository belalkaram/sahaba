<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Attendance\Exceptions\AttendanceScanException;
use App\Models\AccessCredential;
use App\Models\Student;
use App\Models\Tenant;
use Illuminate\Support\Str;

/**
 * Who is behind a scanned code: a printed access card (OD-32), the student's live QR, or the plain student code where the
 * academy allows it.
 */
class ScannedStudentResolver
{
    private const PRINTED_PREFIX = 'QR:CRED:';

    public function __construct(private readonly StudentQrService $qr) {}

    /** @throws AttendanceScanException */
    public function resolve(?string $token, ?string $qrData, Tenant $tenant): Student
    {
        $scan = trim((string) ($token ?? $qrData));
        if ($scan === '') {
            throw new AttendanceRefused('MISSING_SCAN_DATA', 'يرجى إرسال رمز الـ QR (token).');
        }

        return $this->fromPrintedCard($scan)
            ?? ($token !== null && trim($token) !== ''
                ? $this->qr->verifyToken($token, $tenant)['student']
                : $this->fromStudentCode($scan, $tenant));
    }

    /**
     * A `pending` card is one the student never signed in with. That is normal for a student who only comes to the centre,
     * so it scans; scanning does not activate it (signing in does).
     */
    private function fromPrintedCard(string $scan): ?Student
    {
        $credential = AccessCredential::with('student.user')->where('credential_code', Str::after($scan, self::PRINTED_PREFIX))->first();
        if (! $credential) {
            return null;
        }
        if ($credential->isRevoked()) {
            throw new AttendanceRefused('CREDENTIAL_REVOKED', 'بطاقة الدخول ملغاة وغير صالحة للاستخدام.');
        }
        if ($credential->isExpired()) {
            throw new AttendanceRefused('CREDENTIAL_EXPIRED', 'بطاقة الدخول منتهية الصلاحية.');
        }
        if (! in_array($credential->status, ['active', 'pending'], true) || ! $credential->student) {
            throw new AttendanceRefused('CREDENTIAL_INACTIVE', 'بطاقة الدخول غير مفعلة.');
        }

        return $credential->student;
    }

    private function fromStudentCode(string $scan, Tenant $tenant): Student
    {
        if (! ($tenant->brand_settings['allow_static_student_code_scan'] ?? false)) {
            throw new AttendanceRefused('STATIC_SCAN_NOT_ALLOWED', 'مسح كود الطالب الثابت غير مسموح به في هذه المؤسسة. يرجى مسح رمز الـ QR الديناميكي للبطاقة.');
        }

        $student = (Str::isUuid($scan) ? Student::with('user')->find($scan) : null)
            ?? Student::with('user')->where('student_code', $scan)->first();

        return $student ?? throw new AttendanceRefused('INVALID_QR_CREDENTIAL', 'لم يتم العثور على طالب مطابق لكود البطاقة الممسوح.');
    }
}
