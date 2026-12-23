import { apiClient } from '../../lib/api-client';

export interface WaapiSettingsStatus {
  configured: boolean;
  enabled: boolean;
  using_platform_account?: boolean;
  effective_enabled?: boolean;
  base_url: string;
  has_auth_key: boolean;
  auth_key_masked: string | null;
  has_app_key: boolean;
  app_key_masked: string | null;
  default_device_id: string | null;
}

export interface WaapiUpdateSettingsPayload {
  enabled?: boolean;
  base_url?: string;
  auth_key?: string;
  app_key?: string;
  default_device_id?: string;
}

export interface WaapiSendPayload {
  mode?: 'auto' | 'app' | 'conversation' | 'group';
  to?: string;
  recipient_user_id?: string;
  group_id?: string;
  device_id?: string;
  type?: 'text' | 'media' | 'template';
  message?: string;
  file?: string;
  template_id?: string;
  variables?: string[];
}

export interface WaapiLogEntry {
  id: string;
  recipient_phone: string;
  event_key: string;
  template_name: string;
  parameters: Record<string, unknown> | null;
  status: string;
  provider_message_id: string | null;
  error: string | null;
  created_at: string;
}

export const waapiApi = {
  async settings(): Promise<WaapiSettingsStatus> {
    const res = await apiClient.get<{ waapi: WaapiSettingsStatus }>('/integrations/waapi/settings');
    return res.data.waapi;
  },

  async updateSettings(payload: WaapiUpdateSettingsPayload): Promise<WaapiSettingsStatus> {
    const res = await apiClient.put<{ waapi: WaapiSettingsStatus }>('/integrations/waapi/settings', payload);
    return res.data.waapi;
  },

  async disconnect(): Promise<WaapiSettingsStatus> {
    const res = await apiClient.delete<{ waapi: WaapiSettingsStatus }>('/integrations/waapi/settings');
    return res.data.waapi;
  },

  async listDevices(): Promise<unknown> {
    const res = await apiClient.get<{ result: unknown }>('/integrations/waapi/devices');
    return res.data.result;
  },

  async createDevice(name: string): Promise<unknown> {
    const res = await apiClient.post<{ result: unknown }>('/integrations/waapi/devices', { name });
    return res.data.result;
  },

  async deleteDevice(uuid: string): Promise<unknown> {
    const res = await apiClient.delete<{ result: unknown }>(`/integrations/waapi/devices/${encodeURIComponent(uuid)}`);
    return res.data.result;
  },

  async getDeviceQr(uuid: string): Promise<unknown> {
    const res = await apiClient.get<{ result: unknown }>(`/integrations/waapi/devices/${encodeURIComponent(uuid)}/qr`);
    return res.data.result;
  },

  async getDeviceStatus(uuid: string): Promise<unknown> {
    const res = await apiClient.get<{ result: unknown }>(`/integrations/waapi/devices/${encodeURIComponent(uuid)}/status`);
    return res.data.result;
  },

  async sendMessage(payload: WaapiSendPayload): Promise<unknown> {
    const res = await apiClient.post<{ result: unknown }>('/integrations/waapi/messages/send', payload);
    return res.data.result;
  },

  async logs(): Promise<WaapiLogEntry[]> {
    const res = await apiClient.get<{ logs: WaapiLogEntry[] }>('/integrations/waapi/logs');
    return res.data.logs;
  },

  async sendStudentWhatsApp(
    studentId: string,
    payload: {
      message?: string;
      credential_code?: string;
      plain_text_secret?: string;
      file?: string;
    }
  ): Promise<{ sent: boolean; message_id: string | null }> {
    const res = await apiClient.post<{ sent: boolean; message_id: string | null }>(
      `/students/${encodeURIComponent(studentId)}/whatsapp`,
      payload
    );
    return res.data;
  },

  async sendBulkStudentsWhatsApp(payload: {
    student_ids: string[];
    message: string;
    file?: string;
  }): Promise<{
    sent: number;
    failed: number;
    results: Array<{ student_id: string; name: string; status: 'sent' | 'failed'; error?: string }>;
  }> {
    const res = await apiClient.post<{
      sent: number;
      failed: number;
      results: Array<{ student_id: string; name: string; status: 'sent' | 'failed'; error?: string }>;
    }>('/students/whatsapp/bulk', payload);
    return res.data;
  },
};
