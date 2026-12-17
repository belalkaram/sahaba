'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../lib/api-client';
import { myAssessmentsApi } from '../api/my-assessments-api';
import { MY_ASSESSMENTS_PAGE_SIZE, type MyAssessmentPage, type MyAssignment, type MyExam } from '../types';

export type LoadState = 'loading' | 'ready' | 'forbidden' | 'error';

export interface MyAssessmentsResult<T> {
  items: T[];
  total: number;
  state: LoadState;
  reload: () => void;
}

type PageFetcher<T> = (perPage: number) => Promise<MyAssessmentPage<T>>;

/**
 * The list owner: `undefined` while the session is still loading, `null` for a signed-in account without a
 * student profile (the backend would answer 403), otherwise the student id. A primitive, so effects that
 * depend on it do not rerun when the user object is rebuilt.
 */
export type StudentKey = string | null | undefined;

export function studentKeyOf(user: { student?: { id: string } | null } | null | undefined): StudentKey {
  if (!user) return undefined;
  return user.student?.id ?? null;
}

/**
 * Loads one bounded page for the signed-in student. Keyed on the student id (not the whole user object),
 * so a refreshed session object does not refetch. 403 and other failures are their own states, never empty data.
 */
function useMyList<T>(studentId: StudentKey, fetcher: PageFetcher<T>): MyAssessmentsResult<T> {
  const [page, setPage] = useState<MyAssessmentPage<T>>({ items: [], total: 0 });
  const [state, setState] = useState<LoadState>('loading');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    // Session still loading, or not a student: nothing to ask the server for.
    if (!studentId) return;
    let cancelled = false;
    fetcher(MY_ASSESSMENTS_PAGE_SIZE)
      .then((result) => {
        if (cancelled) return;
        setPage(result);
        setState('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState(err instanceof ApiError && err.status === 403 ? 'forbidden' : 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, version, fetcher]);

  const reload = useCallback(() => {
    setState('loading');
    setVersion((v) => v + 1);
  }, []);

  return { items: page.items, total: page.total, state: studentId === null ? 'forbidden' : state, reload };
}

// Module-level fetchers: stable identities, so they never retrigger the effect.
const fetchAssignments: PageFetcher<MyAssignment> = (perPage) => myAssessmentsApi.getMyAssignments({ perPage });
const fetchExams: PageFetcher<MyExam> = (perPage) => myAssessmentsApi.getMyExams({ perPage });

export function useMyAssignments(studentId: StudentKey): MyAssessmentsResult<MyAssignment> {
  return useMyList(studentId, fetchAssignments);
}

export function useMyExams(studentId: StudentKey): MyAssessmentsResult<MyExam> {
  return useMyList(studentId, fetchExams);
}

/** Overall state of several lists: loading until all settle, then the most serious failure wins. */
export function combineLoadStates(...states: LoadState[]): LoadState {
  if (states.includes('loading')) return 'loading';
  if (states.includes('error')) return 'error';
  if (states.includes('forbidden')) return 'forbidden';
  return 'ready';
}
