import { apiClient } from '../../lib/api-client';
import { getDeviceIdentity } from '../../lib/device-identity';
import { tokenStore } from '../../lib/token-store';

export interface AdultSignupPayload {
  name: string;
  email?: string;
  phone?: string;
  country?: string;
  password: string;
  password_confirmation: string;
  email_token?: string;
}

export interface LearnerAccessSettings {
  /** The creator chooses whether to offer exams and assignments (module `assessment`). */
  assessments_enabled: boolean;
  device_limit: number;
  min: number;
  max: number;
}

export interface LearnerDeviceItem {
  id: string;
  user_agent: string | null;
  first_seen_at: string;
  last_seen_at: string;
}

export const creatorApi = {
  /** SEG-3 / ADR-012 §3: adult learner self-signup for content_creator tenants. */
  async adultSignup(tenantSlug: string, payload: AdultSignupPayload): Promise<{ token: string }> {
    const device = getDeviceIdentity();
    apiClient.setTenant(tenantSlug);
    const res = await apiClient.post<{ token: string }>(
      '/public/learners/signup',
      {
        ...payload,
        device_id: device.id,
      },
      { tenant: tenantSlug, skipUnauthorizedHandler: true },
    );
    const { token } = res.data;
    tokenStore.setToken(token);
    tokenStore.setTenant(tenantSlug);
    apiClient.setToken(token);
    apiClient.setTenant(tenantSlug);
    return { token };
  },

  /** SEG-4 / ADR-012 §4: creator learner device limit setting (1..5). */
  async getLearnerAccess(): Promise<LearnerAccessSettings> {
    return (await apiClient.get<LearnerAccessSettings>('/tenant/learner-access')).data;
  },

  async updateLearnerAccess(
    changes: { device_limit?: number; assessments_enabled?: boolean },
  ): Promise<LearnerAccessSettings> {
    return (await apiClient.put<LearnerAccessSettings>('/tenant/learner-access', changes)).data;
  },

  async getStudentDevices(studentId: string): Promise<{ devices: LearnerDeviceItem[]; limit: number }> {
    return (await apiClient.get<{ devices: LearnerDeviceItem[]; limit: number }>(`/students/${studentId}/devices`)).data;
  },

  async resetStudentDevices(studentId: string): Promise<{ removed: number }> {
    return (await apiClient.delete<{ removed: number }>(`/students/${studentId}/devices`)).data;
  },
};
