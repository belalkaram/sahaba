import { apiClient } from '../../lib/api-client';

/** The assistants a teacher allows to do one of the teacher's jobs: package payments (PAY-REV-2) or registrations (OD-62). */
export interface PaymentReviewer {
  staff_id: string;
  name: string;
}

export interface PaymentReviewers {
  allowed: PaymentReviewer[];
  candidates: PaymentReviewer[];
}

function reviewersApi(path: string) {
  return {
    async list(): Promise<PaymentReviewers> {
      return (await apiClient.get<PaymentReviewers>(path)).data;
    },
    async allow(staffId: string): Promise<PaymentReviewers> {
      return (await apiClient.post<PaymentReviewers>(path, { staff_id: staffId })).data;
    },
    async revoke(staffId: string): Promise<PaymentReviewers> {
      return (await apiClient.delete<PaymentReviewers>(`${path}/${staffId}`)).data;
    },
  };
}

export const paymentReviewersApi = reviewersApi('/me/payment-reviewers');
export const registrationReviewersApi = reviewersApi('/me/registration-reviewers');
