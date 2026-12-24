'use client';

/**
 * R7A — Student Dashboard Page
 * Modularized into features/student-dashboard (< 180 lines).
 */

import React, { useEffect, useState, useMemo } from 'react';
import { CalendarCheck, CreditCard, GraduationCap, QrCode } from 'lucide-react';
import { ShortcutsCard, type Shortcut } from '../../../features/home/shortcuts-card';
import { useAuth } from '../../../context/auth-context';
import { useOpenPage } from '../../../hooks/use-page-access';
import { useTenant } from '../../../context/tenant-context';
import { educationApi } from '../../../lib/education-api';
import { integrationApi } from '../../../lib/integration-api';
import { analyticsApi } from '../../../lib/analytics-api';
import { attendanceApi } from '../../../lib/attendance-api';
import type {
  Course,
  Meeting,
  StudentAnalyticsSnapshot,
  ClassSession,
  LessonProgressData,
  Lesson,
} from '../../../types';
import { Skeleton } from '../../../components/ui/skeleton';
import {
  StudentHeroBanner,
  LinkedAcademiesWidget,
  StudentKpiGrid,
  ContinueLearningCard,
  UpcomingDeadlinesWidget,
  DeadlineItem,
  SavedVideosWidget,
  StudentCoursesSection,
  StudentProgressWidget,
  StudentActivityWidget,
} from '../../../features/student-dashboard';
import { MY_ASSESSMENTS_PAGE_SIZE, myAssessmentsApi, type MyAssignment } from '../../../features/student-assessments';

import { formatRelative } from '../../../lib/format';
import { partial } from '../../../lib/partial-failure';

/** One tap away on a phone, where the bottom bar has only four places. */
const SHORTCUTS: Shortcut[] = [
  { id: 'card', page: 'student.card', href: '/student/card', title: 'بطاقتي الرقمية', hint: 'كود حضورك', icon: <QrCode size={20} aria-hidden /> },
  { id: 'attendance', page: 'student.attendance', href: '/student/attendance', title: 'سجل الحضور', hint: 'حضورك وغيابك', icon: <CalendarCheck size={20} aria-hidden /> },
  { id: 'payments', page: 'student.payments', href: '/student/payments', title: 'مدفوعاتي', hint: 'الإيصالات وحالتها', icon: <CreditCard size={20} aria-hidden /> },
  { id: 'grades', page: 'student.grades', href: '/student/grades', title: 'درجاتي وشهاداتي', hint: 'نتايجك كلها', icon: <GraduationCap size={20} aria-hidden /> },
];

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const { setTenantSlug } = useTenant();
  const isOpen = useOpenPage();
  // Everything about lessons follows the subjects page: an offline-only academy has none.
  const hasCourses = isOpen('student.courses');
  const [courses, setCourses] = useState<Course[]>([]);
  const [progressList, setProgressList] = useState<Array<LessonProgressData & { lesson?: Lesson }>>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [assignments, setAssignments] = useState<MyAssignment[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [snapshot, setSnapshot] = useState<StudentAnalyticsSnapshot | null>(null);
  const [linkedAcademies, setLinkedAcademies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const studentId = user?.student?.id;
  const signedIn = Boolean(user);

  useEffect(() => {
    // Not signed in yet: wait for the session.
    if (!signedIn) return;
    let cancelled = false;

    // One parallel batch, no sequential phases (PERF-10): assignments and sessions come from the student's
    // own /me endpoints instead of one request per course / per class.
    const loadData = async () => {
      try {
        setLoading(true);
        const [cList, progList, mList, myAssignments, mySessions, academiesData, snap] = await Promise.all([
          educationApi.getCourses().catch(partial([])),
          educationApi.getMyProgress().catch(partial([])),
          integrationApi.getMeetings().catch(partial([])),
          studentId
            ? myAssessmentsApi
                .getMyAssignments({ perPage: MY_ASSESSMENTS_PAGE_SIZE })
                .then((page) => page.items)
                .catch(partial([] as MyAssignment[]))
            : Promise.resolve([] as MyAssignment[]),
          attendanceApi.getMySessions().catch(partial([] as ClassSession[])),
          educationApi.getStudentAcademies().catch(partial({ academies: [], total_academies: 0 })),
          studentId ? analyticsApi.getStudentDashboard(studentId).catch(partial(null)) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        setCourses(cList);
        setProgressList(progList);
        setMeetings(mList);
        setAssignments(myAssignments);
        setSessions(mySessions);
        if (academiesData && academiesData.academies) {
          setLinkedAcademies(academiesData.academies);
        }
        if (snap) setSnapshot(snap);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
    // Keyed on the student id: a rebuilt user object must not refetch the whole dashboard.
  }, [studentId, signedIn]);

  const studentName = user?.name || user?.email || '';
  const studentCode = user?.student?.student_code || 'بدون كود';

  const firstCourse = courses[0];
  const firstLesson = firstCourse?.lessons?.[0];
  const continueLearningData = useMemo(() => {
    if (!firstCourse) return null;
    return {
      courseTitle: firstCourse.title,
      courseCode: firstCourse.code,
      lessonTitle: firstLesson ? firstLesson.title : 'ما فيه دروس حالياً',
      lessonDuration: firstLesson?.duration_minutes ? `${firstLesson.duration_minutes} دقيقة` : 'غير محدد',
      progressPercentage: Number(snapshot?.lesson_completion_rate ?? 0),
      lastWatchedTime: snapshot?.last_activity_at ? formatRelative(snapshot.last_activity_at) : 'ما فيه نشاط للحين',
    };
  }, [firstCourse, firstLesson, snapshot]);

  const upcomingDeadlines: DeadlineItem[] = useMemo(() => {
    return assignments
      .filter((a) => a.due_at && new Date(a.due_at) > new Date())
      .map((a) => {
        const hours = Math.round(
          (new Date(a.due_at!).getTime() - new Date().getTime()) / (1000 * 60 * 60)
        );
        return {
          id: a.id,
          title: a.title,
          courseTitle: a.course.title,
          type: 'assignment' as const,
          dueText: `باقي ${hours} ساعة`,
          dueHoursRemaining: hours,
          link: '/student/assignments',
        };
      })
      .slice(0, 4);
  }, [assignments]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 w-full rounded-lg" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-start">
      <StudentHeroBanner
        name={studentName}
        studentCode={studentCode}
        meetings={meetings}
      />

      <ShortcutsCard title="اختصارات" items={SHORTCUTS} />

      <LinkedAcademiesWidget
        academies={linkedAcademies}
        onSelectTenant={(slug) => setTenantSlug(slug)}
      />

      {/* Top Academic KPIs */}
      <StudentKpiGrid snapshot={snapshot} />

      {/* Primary Academic Progress Section */}
      {hasCourses && (
        <StudentProgressWidget
          snapshot={snapshot}
          courses={courses}
          progressList={progressList}
        />
      )}

      {/* Quick Resume Card */}
      {hasCourses && <ContinueLearningCard data={continueLearningData} />}

      {/* Enrolled Courses (All, Current/In-Progress, Completed) with Real Data */}
      {hasCourses && (
        <StudentCoursesSection
          userId={user?.id}
          courses={courses}
          progressList={progressList}
        />
      )}

      {/* Saved Videos with Bookmark Capability */}
      {hasCourses && (
        <SavedVideosWidget
          userId={user?.id}
          courses={courses}
        />
      )}

      {/* Learning Activity & Upcoming Deadlines Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <StudentActivityWidget
          sessions={sessions}
          assignments={assignments}
          meetings={meetings}
          progressList={progressList}
        />
        {isOpen('student.assignments') && <UpcomingDeadlinesWidget deadlines={upcomingDeadlines} />}
      </div>
    </div>
  );
}
