'use client';

import { STORES, cursorDeleteAll, dbGet } from '@/lib/indexeddb';
import { format } from 'date-fns';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

/** Shape of an assessment draft record stored in IndexedDB. */
interface AssessmentDraftValue {
  response?: { id?: string };
  batchEnd?: string;
}

/**
 * Deletes stale IndexedDB drafts whenever the route changes.
 *
 * Assessment drafts are removed when their research batch has expired, or
 * when they are submitted copies (`response.id` set) outside an exempt route.
 * Unsubmitted drafts are always kept so a research flow can resume.
 *
 * @returns Always `null`; the component only performs side effects.
 */
export default function RouteResponseCleaner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    let cancelled = false;

    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    (async () => {
      let isSkipCleanup = false;
      try {
        const saved = await dbGet<{ value: string }>(STORES.uiPreferences, [
          '',
          'skip-response-cleanup'
        ]);
        isSkipCleanup = saved?.value === 'true';
      } catch (err: unknown) {
        console.warn('[IndexedDB]', err);
      }
      if (cancelled) return;

      const categoryParam = searchParams.get('category');
      const today = format(new Date(), 'yyyy-MM-dd');

      cursorDeleteAll(
        STORES.assessmentDrafts,
        (value: unknown, key: IDBValidKey) => {
          const draft = value as AssessmentDraftValue;
          const questionnaireId = Array.isArray(key) ? key[1] : '';
          const id = searchParams.get('id');
          const isOnQuestionnairePage =
            pathname === '/assessments' && id === questionnaireId;
          const isOnAuthPage = pathname.includes('/auth');
          const isOnResultPage =
            pathname === '/record' && id && categoryParam === '1';
          const isOnReportPage = pathname === '/report';

          const isExpired =
            typeof draft.batchEnd === 'string' && draft.batchEnd < today;
          if (isExpired) return !isSkipCleanup;

          const isSubmitted =
            typeof draft.response?.id === 'string' &&
            draft.response.id.length > 0;
          if (!isSubmitted) return false;

          return (
            !isOnQuestionnairePage &&
            !isOnResultPage &&
            !isOnReportPage &&
            !isOnAuthPage
          );
        }
      ).catch((err: unknown) => console.warn('[IndexedDB]', err));

      const isOnSoapPage =
        pathname === '/record/edit' || pathname === '/assessments/soap';
      const isOnAuthPage = pathname.includes('/auth');

      if (!isOnSoapPage && !isOnAuthPage) {
        cursorDeleteAll(STORES.soapDrafts, () => true).catch((err: unknown) =>
          console.warn('[IndexedDB]', err)
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname, searchParams]);

  return null;
}
