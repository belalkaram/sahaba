import assert from 'node:assert/strict';
import test from 'node:test';
import { clockLabel, dueQuestion, embedKind, lessonLock, parseClock, trackableUrl, withLooseLessons } from '../src/features/lessons/lesson-rules.ts';
import type { StudentLessonQuestion } from '../src/features/lessons/lesson-questions-api';
import type { Course, Lesson } from '../src/types';

const question = (id: string, at: number, extra: Partial<StudentLessonQuestion> = {}): StudentLessonQuestion => ({
  id, at_seconds: at, prompt: id, options: ['a', 'b'], is_required: false, answer: null, ...extra,
});
const answered = { chosen_option: 0, is_correct: true, correct_option: 0, explanation: null };

test('a moment of the video is read and written the same way', () => {
  for (const [text, seconds] of [['0:00', 0], ['1:30', 90], ['١:٣٠', 90], ['5', 300], ['1:01:40', 3700]] as const) assert.equal(parseClock(text), seconds);
  for (const bad of ['', 'abc', '1:75', '1:2:3:4', '-5', '1.5']) assert.equal(parseClock(bad), null, bad);
  for (const seconds of [0, 59, 60, 3599, 3600, 7325]) assert.equal(parseClock(clockLabel(seconds)), seconds);
});

test('a question comes at its moment, once, and a jump forward does not lose it', () => {
  const list = [question('start', 0, { answer: answered }), question('mid', 60), question('late', 120, { is_required: true })];
  assert.equal(dueQuestion(list, 59, new Set()), null);
  assert.equal(dueQuestion(list, 60, new Set())?.id, 'mid');
  assert.equal(dueQuestion(list, 500, new Set())?.id, 'mid');
  assert.equal(dueQuestion(list, 500, new Set(['mid']))?.id, 'late');
  assert.equal(dueQuestion([question('after-the-end', 9999)], 300, new Set()), null);
  assert.equal(dueQuestion([question('after-the-end', 9999)], 300, new Set(), true)?.id, 'after-the-end');
});

test('only YouTube and Vimeo tell the page their time', () => {
  assert.equal(embedKind('https://www.youtube-nocookie.com/embed/x?rel=0'), 'youtube');
  assert.equal(embedKind('https://player.vimeo.com/video/1'), 'vimeo');
  assert.equal(embedKind('https://drive.google.com/file/d/x/preview'), 'other');
  assert.equal(embedKind('https://youtube.com.evil.test/embed/x'), 'other');
  assert.equal(embedKind('nonsense'), 'other');
  const url = new URL(trackableUrl('https://www.youtube-nocookie.com/embed/x?rel=0', 'https://a.test'));
  assert.deepEqual([url.searchParams.get('rel'), url.searchParams.get('enablejsapi'), url.searchParams.get('origin')], ['0', '1', 'https://a.test']);
  assert.equal(trackableUrl('https://drive.google.com/file/d/x/preview', 'https://a.test'), 'https://drive.google.com/file/d/x/preview');
});

test('a package is offered only when a package is what is missing', () => {
  for (const reason of ['not_open_yet', 'closed', 'previous_unit', 'draft'] as const) assert.equal(lessonLock({ allowed: false, reason }).needsPackage, false);
  for (const reason of ['not_enrolled', 'no_entitlement', 'expired'] as const) assert.equal(lessonLock({ allowed: false, reason }).needsPackage, true);
});

test('lessons without a unit are shown as the last group', () => {
  const course = { id: 'c', modules: [{ id: 'm', lessons: [] }], unassigned_lessons: [{ id: 'l' } as Lesson] } as unknown as Course;
  assert.deepEqual(withLooseLessons(course).modules?.map((m) => m.lessons?.length), [0, 1]);
  assert.equal(withLooseLessons({ ...course, unassigned_lessons: [] }).modules?.length, 1);
});
