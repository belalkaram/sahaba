'use client';

import { useEffect, useState } from 'react';
import { publicAcademyApi } from '../../lib/public-api';
import { accountCodeProblem } from '../../lib/validation';

/** The public name behind an account code, or null while unknown (then the code itself is shown). */
export function useAcademyName(slug: string): string | null {
  const [found, setFound] = useState<{ slug: string; name: string } | null>(null);

  useEffect(() => {
    if (accountCodeProblem(slug)) return;
    let cancelled = false;
    publicAcademyApi
      .academy(slug)
      .then((a) => !cancelled && setFound({ slug, name: a.name }))
      // Only a label: a wrong code is reported when the form is sent.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return found?.slug === slug ? found.name : null;
}
