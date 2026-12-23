export interface FormattedAlertError {
  title: string;
  description?: string;
}

interface ApiErrorLike extends Error {
  code?: unknown;
  status?: unknown;
  details?: Record<string, unknown>;
}

const DEFAULT_ERROR_TITLE = 'صار خطأ أثناء تنفيذ العملية';

const GENERIC_ENGLISH_MESSAGES = new Set([
  'the given data was invalid.',
  'this action is unauthorized.',
  'the requested resource was not found.',
  'unauthenticated.',
  'method not allowed for this route.',
  'request failed',
  'internal server error',
  'server error',
  'bad request',
  'forbidden',
  'not found',
  'conflict',
  'unprocessable content',
  'unprocessable entity',
  'too many requests',
]);

const CODE_MESSAGES: Record<string, string> = {
  VALIDATION_FAILED: 'البيانات المدخلة غير صحيحة، راجع الحقول وجرّب مرة ثانية.',
  UNAUTHENTICATED: 'انتهت جلستك، سجّل دخولك مرة ثانية.',
  FORBIDDEN: 'ما عندك صلاحية لتنفيذ هذا الإجراء.',
  RESOURCE_NOT_FOUND: 'العنصر المطلوب غير موجود أو انحذف.',
  TENANT_NOT_FOUND: 'الأكاديمية المطلوبة غير موجودة.',
  TENANT_INACTIVE: 'حساب الأكاديمية موقّف حالياً.',
  METHOD_NOT_ALLOWED: 'هذا الإجراء غير مدعوم حالياً.',
  TOO_MANY_REQUESTS: 'أرسلت طلبات كثيرة خلال وقت قصير، انتظر شوي وجرّب مرة ثانية.',
  INTERNAL_SERVER_ERROR: 'صار خطأ في الخادم، جرّب مرة ثانية بعد شوي.',
  GOOGLE_NOT_CONNECTED: 'لا يوجد تخزين Google Drive متصل حالياً. اربط حساب Google Drive للمنصة أو للمؤسسة لتفعيل رفع الملفات.',
  STORAGE_FULL: 'لا توجد مساحة كافية في حسابات تخزين Google Drive لهذا الملف. تواصل مع إدارة المنصة.',
  PROVIDER_TIMEOUT: 'انتهت مهلة الاتصال بخدمة Google Drive. حاول مرة ثانية بعد قليل.',
  PROVIDER_ERROR: 'تعذّر حفظ أو قراءة الملف من Google Drive. حاول مرة ثانية.',
};

const TECHNICAL_NOISE_RE = /\b(SQLSTATE|PDOException|QueryException|Integrity constraint violation|Syntax error or access violation|Stack trace|ECONNREFUSED)\b/i;
const NETWORK_ERROR_RE = /\b(Failed to fetch|NetworkError|Load failed|fetch failed)\b/i;

function isGenericEnglish(msg: string): boolean {
  return GENERIC_ENGLISH_MESSAGES.has(msg.trim().toLowerCase());
}

function isTechnicalNoise(msg: string): boolean {
  return TECHNICAL_NOISE_RE.test(msg);
}

function extractValidationDetails(details?: Record<string, unknown>): string[] {
  if (!details || typeof details !== 'object') return [];
  const messages: string[] = [];

  for (const value of Object.values(details)) {
    if (typeof value === 'string' && value.trim()) {
      messages.push(value.trim());
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string' && item.trim()) {
          messages.push(item.trim());
        }
      }
    }
    if (messages.length >= 2) break;
  }

  return messages;
}

function extractRawMessage(err: unknown): {
  message?: string;
  code?: string;
  status?: number;
  details?: Record<string, unknown>;
} {
  if (err instanceof Error && err.name === 'ApiError') {
    const apiErr = err as ApiErrorLike;
    return {
      message: apiErr.message,
      code: typeof apiErr.code === 'string' ? apiErr.code : undefined,
      status: typeof apiErr.status === 'number' ? apiErr.status : undefined,
      details: apiErr.details,
    };
  }

  if (err && typeof err === 'object') {
    const maybeAxios = err as {
      message?: unknown;
      response?: {
        status?: unknown;
        data?: {
          message?: unknown;
          error?: {
            code?: unknown;
            message?: unknown;
            details?: Record<string, unknown>;
          };
          errors?: Record<string, unknown>;
        };
      };
    };

    const resData = maybeAxios.response?.data;
    if (resData) {
      const msg =
        (typeof resData.error?.message === 'string' && resData.error.message) ||
        (typeof resData.message === 'string' && resData.message) ||
        undefined;
      return {
        message: msg,
        code: typeof resData.error?.code === 'string' ? resData.error.code : undefined,
        status: typeof maybeAxios.response?.status === 'number' ? maybeAxios.response.status : undefined,
        details: resData.error?.details ?? resData.errors,
      };
    }

    if (err instanceof Error) {
      return { message: err.message };
    }
  }

  if (typeof err === 'string' && err.trim()) {
    return { message: err.trim() };
  }

  return {};
}

/**
 * Extracts a clean, user-friendly Arabic alert message from a backend/database error.
 * Preserves specific backend messages, surfaces validation details, and hides raw SQL/stack traces.
 */
export function getErrorMessage(err: unknown, fallback = DEFAULT_ERROR_TITLE): string {
  const { message, code, status, details } = extractRawMessage(err);

  if (message && NETWORK_ERROR_RE.test(message)) {
    return 'تعذر الاتصال بالخادم، تأكد من اتصالك بالإنترنت وجرّب مرة ثانية.';
  }

  const detailMessages = extractValidationDetails(details);
  if (detailMessages.length > 0) {
    return detailMessages.join(' — ');
  }

  if (status && status >= 500) {
    if (message && !isGenericEnglish(message) && !isTechnicalNoise(message)) {
      return message;
    }
    return CODE_MESSAGES.INTERNAL_SERVER_ERROR;
  }

  if (message && !isTechnicalNoise(message) && !isGenericEnglish(message)) {
    return message;
  }

  if (code && CODE_MESSAGES[code]) {
    return CODE_MESSAGES[code];
  }

  if (status === 401) return CODE_MESSAGES.UNAUTHENTICATED;
  if (status === 403) return CODE_MESSAGES.FORBIDDEN;
  if (status === 404) return CODE_MESSAGES.RESOURCE_NOT_FOUND;
  if (status === 409) return 'تعارض في البيانات، حدّث الصفحة وجرّب مرة ثانية.';
  if (status === 422) return CODE_MESSAGES.VALIDATION_FAILED;
  if (status === 429) return CODE_MESSAGES.TOO_MANY_REQUESTS;

  return fallback;
}

/**
 * Formats an error into a title + optional description suitable for a frontend Toast alert.
 */
export function formatAlertError(err: unknown, fallbackTitle = DEFAULT_ERROR_TITLE): FormattedAlertError {
  const detail = getErrorMessage(err, fallbackTitle);
  if (!detail || detail === fallbackTitle) {
    return { title: fallbackTitle };
  }
  return {
    title: fallbackTitle,
    description: detail,
  };
}
