import type { AnnouncementDisplay, AnnouncementFrequency, AnnouncementState, AnnouncementTarget, AnnouncementTone } from '../../lib/announcement-api';

export const DISPLAY_COPY: Record<AnnouncementDisplay, { label: string; hint: string }> = {
  bell: { label: 'إشعار عادي', hint: 'يطلع في جرس التنبيهات فوق، ويقراه الشخص متى ما فتح الجرس.' },
  banner: { label: 'شريط أعلى الصفحة', hint: 'شريط ملوّن فوق كل صفحة، يبقى لين يسكّره بـ ×.' },
  modal: { label: 'نافذة منبثقة', hint: 'تطلع فوق الشاشة أول ما يدخل، وما يقدر يكمّل لين يضغط × — أضمن طريقة إنه يقراها.' },
};

export const FREQUENCY_COPY: Record<AnnouncementFrequency, { label: string; hint: string }> = {
  once: { label: 'مرة وحدة', hint: 'إذا سكّره ما يطلع له مرة ثانية.' },
  persistent: { label: 'يطلع مع كل دخول', hint: 'يرجع يطلع كل ما سجّل دخول، لين يخلص وقته أو تسحبه.' },
};

export const TONE_COPY: Record<AnnouncementTone, string> = {
  info: 'معلومة',
  success: 'خبر سار',
  warning: 'تنبيه',
  danger: 'عاجل',
};

export const TARGET_COPY: Record<AnnouncementTarget, string> = {
  all: 'كل الطلاب',
  courses: 'طلاب مقررات محددة',
  classes: 'طلاب شُعب محددة',
  grades: 'صفوف دراسية محددة',
  students: 'طلاب بالاسم',
};

export const STATE_COPY: Record<AnnouncementState, { label: string; variant: 'success' | 'info' | 'neutral' | 'danger' }> = {
  live: { label: 'منشور الحين', variant: 'success' },
  scheduled: { label: 'مجدول', variant: 'info' },
  ended: { label: 'انتهى', variant: 'neutral' },
  withdrawn: { label: 'مسحوب', variant: 'danger' },
};
