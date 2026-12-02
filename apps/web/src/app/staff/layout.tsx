'use client';

/**
 * G-8 — /staff layout (QR scan, session detail)
 * Same guard and shell as /teacher: these pages are written to sit inside the AppShell, and without
 * a layout a signed-in student or parent reached them with no 403 (docs/system-map/04-gaps.md).
 */

import React from 'react';
import { AppShell } from '../../components/layout/app-shell';
import { ExperienceGuard } from '../../components/guards/ExperienceGuard';
import { useAuth } from '../../context/auth-context';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Admins also reach shared pages here (e.g. /teacher/credentials). Forcing "staff" for them
  // swapped the whole admin sidebar for the much shorter staff one.
  const { experience } = useAuth();
  return (
    <ExperienceGuard allow={['admin', 'staff']}>
      <AppShell experienceOverride={experience === 'admin' ? 'admin' : 'staff'}>{children}</AppShell>
    </ExperienceGuard>
  );
}
