'use client';

import { worksFromFollowUp } from '../../../config/navigation-registry';
import { useAuth } from '../../../context/auth-context';
import { AssistantWorkspace } from '../../../features/follow-up/assistant-workspace';
import { TeacherHome } from '../../../features/home/teacher-home';

/** OD-52: an assistant's home is the follow-up page, not the teacher's dashboard. */
export default function StaffDashboardPage() {
  const { experience, permissions } = useAuth();
  return experience === 'staff' && worksFromFollowUp(permissions) ? <AssistantWorkspace /> : <TeacherHome page="staff.dashboard" />;
}
