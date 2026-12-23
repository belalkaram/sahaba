'use client';

import React from 'react';
import { ThemeProvider } from '../context/theme-context';
import { DialectProvider } from '../context/dialect-context';
import { TenantProvider } from '../context/tenant-context';
import { AuthProvider } from '../context/auth-context';
import { ToastProvider } from './ui/toast';
import { ConfirmProvider } from './ui/confirm-dialog';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <DialectProvider>
        <TenantProvider>
          <AuthProvider>
            <ToastProvider>
              <ConfirmProvider>{children}</ConfirmProvider>
            </ToastProvider>
          </AuthProvider>
        </TenantProvider>
      </DialectProvider>
    </ThemeProvider>
  );
}
