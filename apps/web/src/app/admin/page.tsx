'use client';

import { CenterHome } from '../../features/home/center-home';
import { CreatorHome } from '../../features/home/creator-home';
import { TeacherHome } from '../../features/home/teacher-home';
import { useTenantKind } from '../../hooks/useTenantKind';

/** The owner's home, by kind of account: a creator (ADR-012), a teacher working alone, or an academy with teachers. */
export default function TenantAdminDashboardPage() {
  const kind = useTenantKind();
  if (kind.isCreator) return <CreatorHome />;
  return kind.isTeacher ? <TeacherHome page="admin.dashboard" /> : <CenterHome />;
}
