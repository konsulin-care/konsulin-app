'use client';
/* eslint-disable @typescript-eslint/no-unnecessary-type-conversion */

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import Avatar from '@/components/general/avatar';
import { ResearchQuote } from '@/components/research-quote';
import { useScheduleFilter } from '@/components/shared/hooks/useScheduleFilter';
import SchedulePageShell from '@/components/shared/schedule-page-shell';
import { useAuth } from '@/context/auth/authContext';
import { useDebounce } from '@/hooks/useDebounce';
import { useTranslations } from '@/i18n';
import { IUseClinicParams } from '@/services/clinic';
import { useAppointments } from '@/services/hooks/useAppointments';
import { MergedAppointment } from '@/types/appointment';
import {
  generateAvatarPlaceholder,
  mergeNames,
  parseMergedAppointments
} from '@/utils/helper';
import { capitalizeFirstLetter } from '@/utils/validation';
import { format, parseISO } from 'date-fns';
import Link from 'next/link';
import { useMemo, useState } from 'react';

type Props = {
  readonly fhirId: string;
};

/** True while the appointment awaits payment confirmation. */
function isProcessingStatus(status: string | null): boolean {
  return status === 'proposed' || status === 'pending';
}

/** Pill shown while a proposed/pending appointment awaits payment. */
function ProcessingPill() {
  const t = useTranslations('common');
  return (
    <span className='bg-muted text-foreground rounded-full px-2 py-0.5 text-xs font-medium'>
      {t('processing')}
    </span>
  );
}

/** Session type label with a plain "Session" fallback when the type is absent. */
function AppointmentTypeLabel({
  appointmentType
}: Readonly<{
  appointmentType: string | null;
}>) {
  const t = useTranslations('common');
  return (
    <div className='text-xs text-[hsla(220,9%,19%,0.8)]'>
      {appointmentType
        ? t('session_type', {
            type: `${capitalizeFirstLetter(appointmentType)}`
          })
        : t('session')}
    </div>
  );
}

/** Card displaying a single appointment entry. */
export const AppointmentCard = ({
  appointment
}: {
  appointment: MergedAppointment;
}) => {
  const appointmentStartTime = appointment.slotStart
    ? format(parseISO(appointment.slotStart), 'HH:mm')
    : '-:-';
  const appointmentDate = appointment.slotStart
    ? format(parseISO(appointment.slotStart), 'dd/MM/yyyy')
    : '-/-/-';
  const fullName = mergeNames(
    appointment.practitionerName ?? [],
    appointment.practitionerQualification ?? undefined
  );
  const displayName =
    fullName.trim() === '-' ? appointment.practitionerEmail : fullName;
  const { initials, backgroundColor, seed } = generateAvatarPlaceholder({
    id: appointment.practitionerId ?? undefined,
    name: displayName ?? undefined,
    email: appointment.practitionerEmail ?? undefined
  });
  const placeholderInitials = initials ?? '';
  const placeholderBg = backgroundColor ?? '';
  const photoUrl = appointment.practitionerPhoto?.[0]?.url;

  return (
    <Link
      href={`/schedule?id=${appointment.appointmentId}`}
      className='card mt-4 flex flex-col gap-2 p-4'
    >
      <div className='flex items-center justify-between'>
        <div className='text-xs text-[hsla(220,9%,19%,0.8)]'>
          {appointmentStartTime} - {appointmentDate}
        </div>
        {isProcessingStatus(appointment.appointmentStatus) && (
          <ProcessingPill />
        )}
      </div>

      <hr className='w-full' />
      <div className='flex items-center'>
        <Avatar
          seed={seed}
          initials={placeholderInitials}
          backgroundColor={placeholderBg}
          photoUrl={photoUrl}
          className='mr-2 text-xs'
          imageClassName='mr-2 self-center'
          height={32}
          width={32}
        />
        <div className='mr-auto text-[12px] font-bold'>{displayName}</div>
        <AppointmentTypeLabel appointmentType={appointment.appointmentType} />
      </div>
    </Link>
  );
};

/**
 *
 */
export default function PatientSchedule({ fhirId }: Props) {
  const t = useTranslations('page-header');
  const title = useNavTitle('/schedule');
  const { state: authState } = useAuth();
  const [keyword, setKeyword] = useState<string>('');
  const [sessionsFilter, setSessionsFilter] = useState<IUseClinicParams>({});
  const [selectedTab, setSelectedTab] = useState('upcoming');

  const {
    data: pagesData,
    isLoading: isAppointmentsLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage
  } = useAppointments('Patient', fhirId);

  const debouncedKeyword = useDebounce(keyword, 500);

  const parsedAppointmentsData = useMemo(() => {
    if (
      !pagesData?.pages ||
      pagesData.pages.length === 0 ||
      !authState.isAuthenticated
    )
      return null;

    const combined: import('fhir/r4').Bundle = {
      resourceType: 'Bundle',
      type: 'searchset',
      total: pagesData.pages[0]?.total,
      entry: pagesData.pages.flatMap(p => p.entry ?? [])
    };

    return parseMergedAppointments(combined);
  }, [pagesData, authState]);

  const { upcoming, past } = useScheduleFilter({
    data: parsedAppointmentsData,
    sessionsFilter,
    keyword: debouncedKeyword,
    keywordMatcher: (
      appointment: MergedAppointment,
      query: string
    ): boolean => {
      const fullName = mergeNames(
        appointment.practitionerName ?? [],
        appointment.practitionerQualification ?? undefined
      )?.toLowerCase();
      const email = appointment.practitionerEmail?.toLowerCase();
      return Boolean(
        fullName?.includes(query.toLowerCase()) ||
        email?.includes(query.toLowerCase())
      );
    }
  });

  return (
    <>
      <AppBar
        subtitle={t('subtitle_sessions', {
          upcoming: upcoming.length,
          past: past.length
        })}
      />
      <div className='px-4 pt-4'>
        <PageHeading>{title}</PageHeading>
      </div>
      <ResearchQuote className='px-4' />
      <SchedulePageShell
        keyword={keyword}
        onKeywordChange={setKeyword}
        sessionsFilter={sessionsFilter}
        onFilterChange={(filter: IUseClinicParams) => {
          setSessionsFilter(prevState => ({
            ...prevState,
            ...filter
          }));
        }}
        selectedTab={selectedTab}
        onTabChange={setSelectedTab}
        isLoading={isAppointmentsLoading}
        upcoming={upcoming}
        past={past}
        renderCard={(appointment: MergedAppointment) => (
          <AppointmentCard appointment={appointment} />
        )}
        onLoadMore={() => {
          fetchNextPage().catch(() => {
            /* handled by react-query internally */
          });
        }}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
      />
    </>
  );
}
