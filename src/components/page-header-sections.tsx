'use client';

import Avatar from '@/components/general/avatar';
import ResearchHeaderWidget from '@/components/research/research-header-widget';
import RoleAvatarPopup from '@/components/role-avatar-popup';
import UpcomingSession from '@/components/schedule/upcoming-session';
import { getNow } from '@/constants/date';
import { useTranslations } from '@/i18n';
import type { MergedAppointment, MergedSession } from '@/types/appointment';
import { parseMergedAppointments, parseMergedSessions } from '@/utils/helper';
import {
  addDays,
  endOfDay,
  isAfter,
  isBefore,
  parseISO,
  startOfDay
} from 'date-fns';
import type { Bundle } from 'fhir/r4';
import { Calendar } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';

/** Avatar seed fields consumed by the guest link in AuthArea. */
export interface GuestAvatar {
  seed: string;
  initials: string;
  backgroundColor: string;
}

/** Returns true when the session slot start is still in the future. */
function isFutureSession(slotStart: string | null | undefined): boolean {
  return isAfter(parseISO(slotStart ?? ''), getNow());
}

/**
 * Returns true when the first upcoming session starts today or tomorrow.
 * Sessions further out are not urgent enough to win the header reminder.
 */
export function isSessionWithinWindow(
  data: MergedAppointment[] | MergedSession[] | null | undefined
): boolean {
  const session = data?.[0];
  if (!session?.slotStart) return false;
  const start = parseISO(session.slotStart);
  const now = getNow();
  return (
    !isBefore(start, startOfDay(now)) &&
    !isAfter(start, endOfDay(addDays(now, 1)))
  );
}

/**
 * Computes the single nearest upcoming session for the current role,
 * or null when there is none.
 */
export function useUpcomingSession(
  appointmentData: Bundle | undefined,
  sessionData: Bundle | undefined,
  isPatient: boolean,
  isAuthenticated: boolean
): MergedAppointment[] | MergedSession[] | null {
  const parsedAppointments = useMemo(() => {
    if (!appointmentData || appointmentData.total === 0 || !isAuthenticated) {
      return null;
    }
    return parseMergedAppointments(appointmentData).filter(session =>
      isFutureSession(session.slotStart)
    );
  }, [appointmentData, isAuthenticated]);

  const parsedSessions = useMemo(() => {
    if (!sessionData || sessionData.total === 0 || !isAuthenticated) {
      return null;
    }
    return parseMergedSessions(sessionData).filter(session =>
      isFutureSession(session.slotStart)
    );
  }, [sessionData, isAuthenticated]);

  const allData = isPatient ? parsedAppointments : parsedSessions;
  return allData?.slice(0, 1) ?? null;
}

/** Renders the authenticated avatar or the guest login link. */
export function AuthArea({
  isLoading,
  isAuthenticated,
  indicator,
  displayName,
  guestAvatar
}: Readonly<{
  isLoading: boolean;
  isAuthenticated: boolean;
  indicator: string;
  displayName: string | undefined;
  guestAvatar: GuestAvatar;
}>) {
  const t = useTranslations('page-header');
  const guest = t('guest');
  const guestLabel = guest === 'guest' ? 'Guest' : guest;
  if (!isLoading && isAuthenticated) {
    return <RoleAvatarPopup indicator={indicator} displayName={displayName} />;
  }
  return (
    <Link href='/auth' className='flex items-center gap-2'>
      <div className='flex flex-col text-right'>
        {indicator && (
          <div className='text-foreground text-xs font-normal'>{indicator}</div>
        )}
        <div className='text-foreground text-sm font-bold'>{guestLabel}</div>
      </div>
      <Avatar
        seed={guestAvatar.seed}
        initials={guestAvatar.initials}
        backgroundColor={guestAvatar.backgroundColor}
        height={32}
        width={32}
        className='text-xs'
        imageClassName='self-center'
      />
    </Link>
  );
}

/** Renders the upcoming session card subject to role and data gating. */
export function UpcomingSessionBlock({
  data,
  role,
  isAdmin,
  hideUpcomingSession
}: Readonly<{
  data: MergedAppointment[] | MergedSession[] | null;
  role: string | undefined;
  isAdmin: boolean;
  hideUpcomingSession?: boolean;
}>) {
  if (!data || data.length === 0 || isAdmin || hideUpcomingSession) {
    return null;
  }
  return <UpcomingSession data={data} role={role ?? ''} />;
}

/**
 * Returns true when the upcoming session card may render: session data
 * exists and the block is not gated off for admins or by the page.
 */
export function isSessionCardAvailable(
  data: MergedAppointment[] | MergedSession[] | null | undefined,
  isAdmin: boolean,
  hideUpcomingSession: boolean | undefined
): boolean {
  return (
    data !== null &&
    data !== undefined &&
    data.length > 0 &&
    !isAdmin &&
    !hideUpcomingSession
  );
}

/**
 * Returns true when the session card is the card actually displayed in the
 * header, which is when the "See All" schedule link is relevant: an urgent
 * session wins outright, or research is not eligible so the session falls
 * back into the slot.
 */
export function shouldShowSeeAll(
  hasSessionCard: boolean,
  isSessionUrgent: boolean,
  researchEligible: boolean
): boolean {
  return hasSessionCard && (isSessionUrgent || !researchEligible);
}

/**
 * Returns true when the research progress widget may show in the header:
 * patients and guests only, never admins, practitioners, the research home
 * ('/'), the /research page, or while auth is still loading.
 */
export function canShowResearchHeader({
  isLoadingAuth,
  isAdmin,
  pathname,
  isPatient,
  isAuthenticated
}: Readonly<{
  isLoadingAuth: boolean;
  isAdmin: boolean;
  pathname: string;
  isPatient: boolean;
  isAuthenticated: boolean;
}>): boolean {
  return !(
    isLoadingAuth ||
    isAdmin ||
    pathname === '/' ||
    pathname === '/research' ||
    pathname === '/study' ||
    pathname === '/studies' ||
    (!isPatient && isAuthenticated)
  );
}

/** Renders the research progress widget subject to role and route gating. */
export function ResearchHeaderWidgetSection(
  props: Readonly<{
    isLoadingAuth: boolean;
    isAdmin: boolean;
    pathname: string;
    isPatient: boolean;
    isAuthenticated: boolean;
  }>
) {
  if (!canShowResearchHeader(props)) return null;
  return <ResearchHeaderWidget />;
}

/** Renders the clinic-name loading skeleton or the managing link. */
export function AdminClinicCard({
  isLoading,
  clinicName
}: Readonly<{
  isLoading: boolean;
  clinicName: string | undefined;
}>) {
  const t = useTranslations('page-header');
  const managing = t('currently_managing');
  const managingLabel =
    managing === 'currently_managing' ? 'Currently Managing' : managing;
  if (isLoading) {
    return (
      <div className='card bg-muted mt-4 flex items-center gap-1 p-4'>
        <div className='bg-charcoal-100 mr-[10px] h-5 w-5 animate-pulse rounded' />
        <div className='mr-auto flex flex-col gap-1'>
          <div className='bg-charcoal-100 h-3 w-20 animate-pulse rounded' />
          <div className='bg-charcoal-100 h-4 w-40 animate-pulse rounded' />
        </div>
      </div>
    );
  }
  if (clinicName && clinicName !== '-') {
    return (
      <Link href='/clinic' className='card bg-muted mt-4 flex items-center'>
        <Calendar className='text-foreground mr-[10px] h-5 w-5 shrink-0' />
        <div className='mr-auto flex flex-col'>
          <span className='text-muted-foreground text-[12px]'>
            {managingLabel}
          </span>
          <span className='text-turquoise-deep text-left text-[14px] font-bold'>
            {clinicName}
          </span>
        </div>
      </Link>
    );
  }
  return null;
}
