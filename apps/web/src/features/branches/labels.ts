import type { BranchOwnership } from '../../lib/admin-api';

export const OWNERSHIP_LABELS: Record<BranchOwnership, string> = {
  owned: 'مِلك لنا',
  rented: 'مستأجر',
  external_center: 'مركز خارجي',
};

export const ROOM_TYPES = ['قاعة تدريس عامة', 'مختبر حاسوب', 'مختبر علوم', 'مدرج محاضرات كبير', 'قاعة ورش عمل وتدريب'];

/** The database default for rooms created before the type was chosen. */
export function roomTypeLabel(type: string): string {
  return type === 'classroom' ? ROOM_TYPES[0] : type;
}

export const EQUIPMENT = ['سبورة ذكية', 'سبورة عادية', 'بروجكتر', 'تكييف', 'سماعات', 'أجهزة حاسب', 'كاميرا', 'واي فاي'];
