'use client';

import { InterviewAccordion } from '@/components/general/home/interview/interview-accordion';
import AppDrawer from '@/components/ui/app-drawer';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useTranslations } from '@/i18n';
import type { InterviewResult } from '@/types/recommendation-interview';
import {
  getAllChiefComplaints,
  saveLastInterviewResult
} from '@/utils/recommendation-interview';
import { ShieldPlus } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';

/** Interval between geolocation readiness checks before submitting. */
const GEO_POLL_INTERVAL_MS = 100;

interface ScreeningDrawerProps {
  /** Controls drawer visibility (controlled by the parent). */
  open: boolean;
  /** Dismisses the drawer; also fires after a completed screening. */
  onClose: () => void;
  /** Emits the persisted result on completion (e.g. homepage refresh). */
  onComplete?: (result: InterviewResult, lat?: number, lon?: number) => void;
}

/**
 * Unified screening bottom-sheet shared by the FAB and both home views.
 *
 * Wraps the generic `AppDrawer` with a 2-step sequential accordion:
 * chief concern selection → symptom-focus option. On completion it persists
 * the result to IndexedDB, emits it to the parent, closes, and routes to
 * `/recommendation` when the user is not already on the homepage.
 */
export default function ScreeningDrawer({
  open,
  onClose,
  onComplete
}: Readonly<ScreeningDrawerProps>) {
  const t = useTranslations('interview');
  const tToast = useTranslations('toast');
  const router = useRouter();
  const pathname = usePathname();
  const allComplaints = useMemo(() => getAllChiefComplaints(), []);
  const [pendingResult, setPendingResult] = useState<InterviewResult | null>(
    null
  );
  const geolocation = useGeolocation();
  const geoPollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cancel any pending geolocation poll on unmount so it cannot reschedule
  // itself or submit after the drawer is gone.
  useEffect(
    () => () => {
      if (geoPollTimerRef.current !== null) {
        clearTimeout(geoPollTimerRef.current);
        geoPollTimerRef.current = null;
      }
    },
    []
  );

  /** Persists the result, emits it, then routes off-page when needed. */
  const handleSubmit = useCallback(
    (result: InterviewResult, lat?: number, lon?: number) => {
      void saveLastInterviewResult(result); // skipcq: JS-0098 — fire-and-forget persistence
      onComplete?.(result, lat, lon);
      onClose();
      setPendingResult(null);
      // Homepage renders the stack inline; elsewhere go to results (unless
      // already there, which would restart the page).
      if (pathname !== '/' && pathname !== '/recommendation') {
        router.push('/recommendation');
      }
    },
    [onComplete, onClose, pathname, router]
  );

  /** Closes the drawer and resets state. */
  const handleClose = useCallback(() => {
    setPendingResult(null);
    onClose();
  }, [onClose]);

  /** Called by InterviewAccordion when both steps are complete. */
  const handleAccordionComplete = useCallback((result: InterviewResult) => {
    setPendingResult(result);
  }, []);

  /** Primary CTA click — requests geolocation then submits. */
  const handleCtaClick = useCallback(() => {
    if (!pendingResult) return;

    // Request geolocation, then submit with or without coords
    geolocation.request();

    // Wait for geolocation result (max 3s), then submit
    const checkGeo = () => {
      if (geoPollTimerRef.current !== null) {
        clearTimeout(geoPollTimerRef.current);
        geoPollTimerRef.current = null;
      }

      if (geolocation.loading) {
        // Still loading, wait a bit more
        geoPollTimerRef.current = setTimeout(checkGeo, GEO_POLL_INTERVAL_MS);
        return;
      }

      if (geolocation.lat !== null && geolocation.lon !== null) {
        // Success: submit with coords
        handleSubmit(pendingResult, geolocation.lat, geolocation.lon);
      } else {
        // Error or timeout: show toast and submit without coords
        if (geolocation.error) {
          toast.info(tToast('location_unavailable'));
        }
        handleSubmit(pendingResult);
      }
    };

    // Start checking after a brief delay to allow geolocation to complete
    if (geoPollTimerRef.current !== null) clearTimeout(geoPollTimerRef.current);
    geoPollTimerRef.current = setTimeout(checkGeo, GEO_POLL_INTERVAL_MS);
  }, [pendingResult, geolocation, handleSubmit, tToast]);

  return (
    <AppDrawer
      open={open}
      onClose={handleClose}
      title={t('drawer_title')}
      description={t('drawer_description')}
      ctaLabel={t('drawer_cta')}
      ctaDisabled={!pendingResult}
      onCtaClick={handleCtaClick}
      footerContent={
        <a
          href='tel:119'
          className='border-border bg-card text-charcoal-700 hover:bg-muted mt-2 flex w-full items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium'
        >
          <ShieldPlus className='h-4 w-4' />
          {t('emergency_line')}
        </a>
      }
    >
      <InterviewAccordion
        options={allComplaints}
        onComplete={handleAccordionComplete}
      />
    </AppDrawer>
  );
}
