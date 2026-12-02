import { apiClient } from '../../lib/api-client';

/** PAY-REV-2: the assistants a teacher allows to review the teacher's package payments. */
export interface PaymentReviewer {
  staff_id: string;
  name: string;
}

export interface PaymentReviewers {
  allowed: PaymentReviewer[];
  candidates: PaymentReviewer[];
}

export const paymentReviewersApi = {
  async list(): Promise<PaymentReviewers> {
    const res = await apiClient.get<PaymentReviewers>('/me/payment-reviewers');
    return res.data;
  },

  async allow(staffId: string): Promise<PaymentReviewers> {
    const res = await apiClient.post<PaymentReviewers>('/me/payment-reviewers', { staff_id: staffId });
    return res.data;
  },

  async revoke(staffId: string): Promise<PaymentReviewers> {
    const res = await apiClient.delete<PaymentReviewers>(`/me/payment-reviewers/${staffId}`);
    return res.data;
  },
};
