'use client';

import HeaderReminder from '@/components/header-reminder';
import {
  AdminClinicCard,
  ResearchHeaderWidgetSection,
  UpcomingSessionBlock,
  canShowResearchHeader,
  isSessionCardAvailable,
  isSessionWithinWindow,
  shouldShowSeeAll,
  useUpcomingSession
} from '@/components/page-header-sections';
import {
  isResearchHome,
  normalizePathname,
  shouldHideSessionCard
} from '@/components/page-header-utils';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useAdminClinicName } from '@/hooks/useAdminClinicName';
import { useUpcomingEvents } from '@/hooks/useUpcomingEvents';
import { useTranslations } from '@/i18n';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Renders the hub-page header context cards: the upcoming session or research
 * reminder, the See All link, and the admin clinic card. Returns nothing when
 * no card is eligible.
 *
 * @returns The context cards block, or null when no card renders.
 */
export function PageContextCards() {
  const pathname = normalizePathname(usePathname());
  const { state: authState, isLoading: isLoadingAuth } = useAuth();
  const { appointmentData, sessionData } = useUpcomingEvents();
  const role = authState.userInfo.role_name;
  const isPatient = role === Roles.Patient;
  const isAdmin = role === Roles.ClinicAdmin;
  const { clinicName, isLoading: isClinicNameLoading } =
    useAdminClinicName(isAdmin);
  const researchHome = isResearchHome(
    pathname,
    role,
    authState.isAuthenticated
  );

  const t = useTranslations('page-header');
  const seeAll = t('see_all');
  const seeAllLabel = seeAll === 'see_all' ? 'See All' : seeAll;

  const upcomingData = useUpcomingSession(
    appointmentData,
    sessionData,
    isPatient,
    authState.isAuthenticated
  );

  const hideSessionCard = shouldHideSessionCard(pathname, researchHome, false);
  const hasSessionCard = isSessionCardAvailable(
    upcomingData,
    isAdmin,
    hideSessionCard
  );
  const isSessionUrgent = hasSessionCard && isSessionWithinWindow(upcomingData);

  const researchEligible = canShowResearchHeader({
    isLoadingAuth,
    isAdmin,
    pathname,
    isPatient,
    isAuthenticated: authState.isAuthenticated
  });

  const sessionCard = hasSessionCard ? (
    <UpcomingSessionBlock
      data={upcomingData}
      role={role}
      isAdmin={isAdmin}
      hideUpcomingSession={hideSessionCard}
    />
  ) : undefined;

  const researchCard = researchEligible ? (
    <ResearchHeaderWidgetSection
      isLoadingAuth={isLoadingAuth}
      isAdmin={isAdmin}
      pathname={pathname}
      isPatient={isPatient}
      isAuthenticated={authState.isAuthenticated}
    />
  ) : undefined;

  const showSeeAll = shouldShowSeeAll(
    hasSessionCard,
    isSessionUrgent,
    researchEligible
  );
  const showAdminCard =
    isAdmin &&
    (isClinicNameLoading || (clinicName !== undefined && clinicName !== '-'));

  if (!hasSessionCard && !researchEligible && !showAdminCard) return null;

  return (
    <div className='px-4 pt-4'>
      <HeaderReminder
        isSessionUrgent={isSessionUrgent}
        session={sessionCard}
        research={researchCard}
      />

      {showSeeAll && (
        <div className='mt-1 flex justify-end'>
          <Link href='/schedule' className='text-foreground text-xs'>
            {seeAllLabel}
          </Link>
        </div>
      )}

      {isAdmin && (
        <AdminClinicCard
          isLoading={isClinicNameLoading}
          clinicName={clinicName}
        />
      )}
    </div>
  );
}
