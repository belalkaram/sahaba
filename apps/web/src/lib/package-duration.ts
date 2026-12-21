// No imports: Node's test runner loads this module directly. Same digits as lib/format (OD-17).
const digits = new Intl.NumberFormat('ar-SA-u-nu-arab');
const formatNumber = (n: number) => digits.format(n);

export interface PackageDuration {
  billing_cycle?: string | null;
  duration_months?: number | null;
  duration_days?: number | null;
}

function months(n: number): string {
  if (n === 1) return 'شهر';
  if (n === 2) return 'شهرين';
  return `${formatNumber(n)} ${n <= 10 ? 'شهور' : 'شهر'}`;
}

function days(n: number): string {
  if (n === 1) return 'يوم';
  if (n === 2) return 'يومين';
  return `${formatNumber(n)} ${n <= 10 ? 'أيام' : 'يوم'}`;
}

/** «شهرين و١٠ أيام» — how long one payment lasts, in the words every package screen uses. */
export function packageDuration(pkg: PackageDuration): string {
  switch (pkg.billing_cycle) {
    case 'custom': {
      const parts = [pkg.duration_months ? months(pkg.duration_months) : null, pkg.duration_days ? days(pkg.duration_days) : null].filter(Boolean);
      return parts.length ? parts.join(' و') : 'مدة غير محددة';
    }
    case 'yearly':
      return 'سنة';
    case 'term':
      return 'ترم دراسي';
    case 'one_time':
      return 'دفعة واحدة بدون انتهاء';
    default:
      return 'شهر ميلادي';
  }
}
