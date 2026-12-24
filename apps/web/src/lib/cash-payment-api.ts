import { apiClient } from './api-client';

export interface CashOptions {
  student: { id: string; name: string | null; student_code: string };
  packages: { id: string; name: string; price: string | number; currency: string; billing_cycle: string | null; first_instalment: string | number | null }[];
  instalments: { id: string; sequence: number; amount: string | number; currency: string; due_at: string | null; package_name: string | null }[];
  subscriptions: { id: string; package_name: string | null; period_month: string | null; ends_at: string | null }[];
}

export interface CashPaymentInput {
  student_id: string;
  package_id?: string;
  instalment_id?: string;
  pay_in_instalments?: boolean;
  period_month?: string;
  reference_code?: string;
  notes?: string;
  /** Same key = same payment: a repeated tap or a retry never records it twice. */
  idempotency_key: string;
}

/** Cash taken at the centre's desk. The amount always comes from the package on the server. */
export const cashPaymentApi = {
  async options(studentId: string): Promise<CashOptions> {
    return (await apiClient.get<CashOptions>(`/cash-payments/students/${studentId}`)).data;
  },

  async record(input: CashPaymentInput): Promise<{ already_recorded: boolean }> {
    return (await apiClient.post<{ already_recorded: boolean }>('/cash-payments', input)).data;
  },
};
