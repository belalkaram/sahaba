import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore - Node 24 native test runner requires .ts extension for ESM resolution
import { ApiError } from '../src/lib/api-client.ts';
// @ts-ignore - Node 24 native test runner requires .ts extension for ESM resolution
import { formatAlertError, getErrorMessage } from '../src/lib/error-message.ts';

test('preserves Arabic backend/database business error message verbatim', () => {
  const err = new ApiError('لا يمكن حذف الفرع لوجود قاعات مرتبطة به.', 'BRANCH_HAS_ROOMS', 409);
  assert.equal(getErrorMessage(err), 'لا يمكن حذف الفرع لوجود قاعات مرتبطة به.');
  assert.deepEqual(formatAlertError(err, 'ما قدرنا نحذف الفرع'), {
    title: 'ما قدرنا نحذف الفرع',
    description: 'لا يمكن حذف الفرع لوجود قاعات مرتبطة به.',
  });
});

test('extracts validation field errors from ApiError details', () => {
  const err = new ApiError('The given data was invalid.', 'VALIDATION_FAILED', 422, {
    email: ['البريد الإلكتروني مسجّل مسبقاً.'],
    phone: ['رقم الجوال غير صحيح.'],
  });
  assert.equal(getErrorMessage(err), 'البريد الإلكتروني مسجّل مسبقاً. — رقم الجوال غير صحيح.');
});

test('maps generic English backend error codes to clean Arabic messages', () => {
  assert.equal(
    getErrorMessage(new ApiError('This action is unauthorized.', 'FORBIDDEN', 403)),
    'ما عندك صلاحية لتنفيذ هذا الإجراء.',
  );
  assert.equal(
    getErrorMessage(new ApiError('The requested resource was not found.', 'RESOURCE_NOT_FOUND', 404)),
    'العنصر المطلوب غير موجود أو انحذف.',
  );
  assert.equal(
    getErrorMessage(new ApiError('Unauthenticated.', 'UNAUTHENTICATED', 401)),
    'انتهت جلستك، سجّل دخولك مرة ثانية.',
  );
});

test('hides raw SQLSTATE / database exception traces from users', () => {
  const err = new ApiError(
    'SQLSTATE[23000]: Integrity constraint violation: 1451 Cannot delete or update a parent row',
    'INTERNAL_SERVER_ERROR',
    500,
  );
  assert.equal(getErrorMessage(err), 'صار خطأ في الخادم، جرّب مرة ثانية بعد شوي.');
});

test('handles network fetch failures gracefully', () => {
  const err = new TypeError('Failed to fetch');
  assert.equal(
    getErrorMessage(err),
    'تعذر الاتصال بالخادم، تأكد من اتصالك بالإنترنت وجرّب مرة ثانية.',
  );
});

test('falls back cleanly when error has no usable message', () => {
  assert.deepEqual(formatAlertError(null, 'تعذر حفظ التغييرات'), {
    title: 'تعذر حفظ التغييرات',
  });
});
