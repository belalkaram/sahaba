/**
 * AUD-9: the teacher who owns a class or course assigns their assistants.
 * Backend: GET/POST /{classes|courses}/{id}/assistants, DELETE /{classes|courses}/{id}/assistants/{staffId}.
 */

import { apiClient } from '../../lib/api-client';

export type AssistantTarget = 'classes' | 'courses';

export interface AssistantEntry {
  staff_id: string;
  name: string;
  email: string | null;
  assigned_at: string | null;
}

export interface AssistantsListing {
  assistants: AssistantEntry[];
  /** Active assistants of the academy that are not assigned yet. */
  candidates: AssistantEntry[];
}

export const assistantsApi = {
  async list(target: AssistantTarget, id: string): Promise<AssistantsListing> {
    const res = await apiClient.get<AssistantsListing>(`/${target}/${id}/assistants`);
    return res.data;
  },

  async assign(target: AssistantTarget, id: string, staffId: string): Promise<AssistantEntry[]> {
    const res = await apiClient.post<{ assistants: AssistantEntry[] }>(`/${target}/${id}/assistants`, { staff_id: staffId });
    return res.data.assistants;
  },

  async remove(target: AssistantTarget, id: string, staffId: string): Promise<AssistantEntry[]> {
    const res = await apiClient.delete<{ assistants: AssistantEntry[] }>(`/${target}/${id}/assistants/${staffId}`);
    return res.data.assistants;
  },
};
