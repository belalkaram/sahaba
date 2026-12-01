/**
 * Product identity (OD-22). Single source for the platform name in UI, metadata and manifest.
 * Tenant (academy) names come from the auth session and are shown alongside, never instead of, this.
 */
export const BRAND = {
  nameAr: 'سحابة',
  nameEn: 'Sahaba',
  taglineAr: 'منصة التعلّم السحابية',
  descriptionAr: 'سحابة — منصة تعليمية عربية تجمع لك المقررات والحصص المباشرة والحضور والاختبارات والاشتراكات في مكان واحد، للمراكز والأكاديميات.',
} as const;
