/**
 * PERF-12: pure helpers of the exam builder (features/assessment/exam-builder/lib).
 * Node.js native test runner: node --experimental-strip-types --test tests/exam-builder.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert';
// @ts-ignore - Node 24 native test runner requires .ts extension for ESM resolution
import { totalPoints, canPublishExam, moveQuestion, toReorderItems, QUESTION_TYPE_LABELS, examStatusBadge } from '../src/features/assessment/exam-builder/lib/exam-questions.ts';
// @ts-ignore
import { newQuestionDraft, draftFromQuestion, canSubmitQuestion, parseAcceptableAnswers, toQuestionPayload, addOption, renameOption, removeOption } from '../src/features/assessment/exam-builder/lib/question-draft.ts';
// @ts-ignore
import { DEFAULT_SETTINGS_DRAFT, settingsDraftFromExam, toExamSettingsPayload, needsSplitWindowWarning } from '../src/features/assessment/exam-builder/lib/exam-settings.ts';
// @ts-ignore
import { apiMessage } from '../src/features/assessment/exam-builder/lib/api-message.ts';

describe('exam questions', () => {
  test('totalPoints sums points, coercing numeric strings from the API', () => {
    assert.strictEqual(totalPoints([]), 0);
    assert.strictEqual(totalPoints([{ points: 10 }, { points: '5' as unknown as number }]), 15);
  });

  test('canPublishExam needs a question and a positive total', () => {
    assert.strictEqual(canPublishExam(0, 0), false);
    assert.strictEqual(canPublishExam(2, 0), false);
    assert.strictEqual(canPublishExam(1, 5), true);
  });

  test('moveQuestion swaps neighbours and refuses moves off the list', () => {
    const list = ['a', 'b', 'c'];
    assert.deepStrictEqual(moveQuestion(list, 1, 'up'), ['b', 'a', 'c']);
    assert.deepStrictEqual(moveQuestion(list, 1, 'down'), ['a', 'c', 'b']);
    assert.strictEqual(moveQuestion(list, 0, 'up'), null);
    assert.strictEqual(moveQuestion(list, 2, 'down'), null);
    assert.deepStrictEqual(list, ['a', 'b', 'c'], 'input is not mutated');
  });

  test('toReorderItems numbers from 1', () => {
    assert.deepStrictEqual(toReorderItems([{ id: 'x' }, { id: 'y' }]), [
      { id: 'x', sort_order: 1 },
      { id: 'y', sort_order: 2 },
    ]);
  });

  test('labels and status badges', () => {
    assert.strictEqual(QUESTION_TYPE_LABELS.true_false, 'صح / خطأ');
    assert.deepStrictEqual(examStatusBadge('published'), { variant: 'success', label: 'منشور' });
    assert.deepStrictEqual(examStatusBadge('completed'), { variant: 'neutral', label: 'مسودة' });
  });
});

describe('question draft', () => {
  const base = { id: 'q1', exam_id: 'e1', question_text: 'س', question_type: 'short_answer', points: 4, sort_order: 1 } as const;

  test('a new draft is a three-option multiple choice worth 10', () => {
    const d = newQuestionDraft();
    assert.strictEqual(d.type, 'multiple_choice');
    assert.strictEqual(d.points, 10);
    assert.strictEqual(d.options.length, 3);
    assert.strictEqual(d.correctAnswer, d.options[0]);
  });

  test('draftFromQuestion fills defaults for missing fields', () => {
    const d = draftFromQuestion({ ...base, acceptable_answers: ['a', 'b'] });
    assert.deepStrictEqual(d.options, ['نعم', 'لا']);
    assert.strictEqual(d.correctAnswer, '');
    assert.strictEqual(d.acceptableAnswers, 'a, b');
  });

  test('canSubmitQuestion rejects blank text', () => {
    assert.strictEqual(canSubmitQuestion({ ...newQuestionDraft(), text: '   ' }), false);
    assert.strictEqual(canSubmitQuestion({ ...newQuestionDraft(), text: 'x' }), true);
  });

  test('parseAcceptableAnswers trims and drops empties', () => {
    assert.strictEqual(parseAcceptableAnswers(''), undefined);
    assert.deepStrictEqual(parseAcceptableAnswers(' a , ,b '), ['a', 'b']);
  });

  test('payload sends options only for choice types and correct answer only for auto-graded types', () => {
    const essay = toQuestionPayload({ ...newQuestionDraft(), type: 'essay', text: 't' }, 'create');
    assert.strictEqual(essay.options, undefined);
    assert.strictEqual(essay.correct_answer, undefined);
    const select = toQuestionPayload({ ...newQuestionDraft(), type: 'multiple_select', text: 't' }, 'create');
    assert.strictEqual(select.options?.length, 3);
    assert.strictEqual(select.correct_answer, undefined);
    const tf = toQuestionPayload({ ...newQuestionDraft(), type: 'true_false', correctAnswer: 'true', text: 't' }, 'create');
    assert.strictEqual(tf.correct_answer, 'true');
  });

  test('an empty model answer clears on update but is omitted on create', () => {
    const d = { ...newQuestionDraft(), text: 't', modelAnswer: '', explanation: '' };
    assert.strictEqual(toQuestionPayload(d, 'update').model_answer, '');
    assert.strictEqual(toQuestionPayload(d, 'create').model_answer, undefined);
    assert.strictEqual(toQuestionPayload(d, 'update').explanation, undefined);
  });

  test('option edits: add, rename keeps the correct mark, remove', () => {
    let d = { ...newQuestionDraft(), options: ['A', 'B'], correctAnswer: 'A' };
    d = addOption(d);
    assert.deepStrictEqual(d.options, ['A', 'B', 'الخيار 3']);
    d = renameOption(d, 0, 'A2');
    assert.strictEqual(d.correctAnswer, 'A2');
    d = renameOption(d, 1, 'B2');
    assert.strictEqual(d.correctAnswer, 'A2');
    d = removeOption(d, 2);
    assert.deepStrictEqual(d.options, ['A2', 'B2']);
  });
});

describe('exam settings', () => {
  const exam = { id: 'e', course_id: 'c', title: 'T', total_points: 0, duration_minutes: 0, status: 'draft', opens_at: '2026-12-01T10:30:00.000000Z' } as const;

  test('settingsDraftFromExam applies the form defaults', () => {
    const d = settingsDraftFromExam(exam);
    assert.strictEqual(d.durationMinutes, 60);
    assert.strictEqual(d.maxAttempts, 1);
    assert.strictEqual(d.passingScore, '');
    assert.strictEqual(d.showResults, 'after_publish');
    assert.strictEqual(d.opensAt, '2026-12-01T10:30');
    assert.strictEqual(d.closesAt, '');
  });

  test('payload leaves optional fields out when empty', () => {
    const p = toExamSettingsPayload({ ...DEFAULT_SETTINGS_DRAFT, title: 'T' });
    assert.strictEqual(p.description, undefined);
    assert.strictEqual(p.passing_score, undefined);
    assert.strictEqual(p.opens_at, undefined);
    assert.strictEqual(p.duration_minutes, 60);
    const withScore = toExamSettingsPayload({ ...DEFAULT_SETTINGS_DRAFT, passingScore: 0, opensAt: '2026-12-01T10:30' });
    assert.strictEqual(withScore.passing_score, 0);
    assert.strictEqual(withScore.opens_at, new Date('2026-12-01T10:30').toISOString());
  });

  test('split sessions warn until both window ends are set', () => {
    assert.strictEqual(needsSplitWindowWarning({ splitSessions: false, opensAt: '', closesAt: '' }), false);
    assert.strictEqual(needsSplitWindowWarning({ splitSessions: true, opensAt: 'x', closesAt: '' }), true);
    assert.strictEqual(needsSplitWindowWarning({ splitSessions: true, opensAt: 'x', closesAt: 'y' }), false);
  });
});

describe('apiMessage', () => {
  test('uses the API message or the fallback', () => {
    assert.strictEqual(apiMessage({ response: { data: { message: 'خطأ' } } }, 'fb'), 'خطأ');
    assert.strictEqual(apiMessage(new Error('x'), 'fb'), 'fb');
    assert.strictEqual(apiMessage(null, 'fb'), 'fb');
  });
});
