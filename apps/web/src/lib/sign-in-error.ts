interface ApiErrorLike {
  code?: unknown;
  status?: unknown;
  message?: unknown;
}

const BY_CODE: Record<string, string> = {
  USER_INACTIVE: 'حسابك موقّف أو بانتظار التفعيل. تواصل مع إدارة مؤسستك.',
  AUTH_MODE_PASSWORD_DISABLED: 'هذه المؤسسة تدخل بكود الدخول فقط، اختر «كود الدخول» فوق.',
  AUTH_MODE_COUPON_DISABLED: 'هذه المؤسسة ما تستخدم أكواد الدخول، ادخل بالبريد وكلمة المرور.',
  CREDENTIAL_NOT_FOUND: 'كود الدخول غير موجود في هذه المؤسسة.',
  CREDENTIAL_REVOKED: 'كود الدخول هذا انلغى. اطلب كود جديد من مؤسستك.',
  CREDENTIAL_EXPIRED: 'كود الدخول هذا انتهت مدته. اطلب كود جديد من مؤسستك.',
  CREDENTIAL_NOT_ACTIVE: 'كود الدخول هذا ما تفعّل بعد.',
  INVALID_CREDENTIAL_SECRET: 'الرقم السري للكود غير صحيح.',
  SECOND_DEVICE_PROHIBITED: 'كود الدخول هذا مربوط بجهاز ثاني.',
  SUPPORT_CODE_INVALID: 'رابط الدعم الفني غير صالح. ابدأ جلسة جديدة من لوحة المنصة.',
  SUPPORT_CODE_EXPIRED: 'رابط الدعم الفني انتهى أو انستخدم. ابدأ جلسة جديدة من لوحة المنصة.',
  SUPPORT_CODE_TENANT_MISMATCH: 'رابط الدعم الفني يخص مؤسسة ثانية.',
};

/**
 * Why signing in was refused, in words the person can act on. The account code is named, because right details sent to
 * the wrong academy look exactly like a wrong password.
 */
export function signInError(err: unknown, accountCode: string): string {
  const { code, status, message } = (err ?? {}) as ApiErrorLike;

  if (code === 'INVALID_CREDENTIALS') {
    return `البيانات ما تطابق أي حساب في المؤسسة «${accountCode}». تأكد إن هذه مؤسستك (اضغط «تغيير» فوق)، ثم راجع البريد وكلمة المرور.`;
  }
  if (code === 'TENANT_INACTIVE') {
    return `المؤسسة «${accountCode}» موقّفة حالياً، فما يقدر أحد يدخلها. تفعيلها من إدارة المنصة.`;
  }
  if (typeof code === 'string' && BY_CODE[code]) return BY_CODE[code];
  // The server in front of the API may answer an unknown academy with its own 404 page, so the code is not always there.
  if (code === 'TENANT_NOT_FOUND' || status === 404) {
    return `ما فيه مؤسسة برمز «${accountCode}». راجع الرمز أو اختار مؤسستك من القائمة.`;
  }
  if (status === 429) return 'محاولات كثيرة خلال وقت قصير، انتظر دقيقة وجرّب مرة ثانية.';
  if (typeof status !== 'number') return 'تعذر الاتصال بالخادم، تأكد من اتصالك بالإنترنت وجرّب مرة ثانية.';
  if (status >= 500) return 'صار خطأ في الخادم، جرّب مرة ثانية بعد شوي.';
  // Refusals the API already words in Arabic (closed parent portal, device limit).
  return typeof message === 'string' && /[\u0600-\u06FF]/.test(message) ? message : 'ما قدرنا ندخّلك، جرّب مرة ثانية.';
}

/**
 * Whether a refused session is over, so the person goes back to /login, where signing in says why. Anything else
 * (network, 429, 5xx) is temporary: the token is kept and they retry.
 */
export function sessionIsOver(err: unknown): boolean {
  const { code, status } = (err ?? {}) as ApiErrorLike;
  // 401; the academy was deleted (404), suspended, or closed the parent portal (G-7).
  return status === 401 || status === 404 || (status === 403 && (code === 'TENANT_INACTIVE' || code === 'MODULE_DISABLED'));
}
