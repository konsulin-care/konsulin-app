/* reason: session detail renders conditional sub-sections for avatar, status, and action buttons */
'use client';

import {
  AppBar,
  PageHeading,
  useNavTitle,
  type Crumb
} from '@/components/app-bar';
import Avatar from '@/components/general/avatar';
import ContentWraper from '@/components/general/content-wraper';
import EmptyState from '@/components/general/empty-state';
import { LoadingSpinnerIcon } from '@/components/icons';
import { useTranslations } from '@/i18n';
import { useAppointment } from '@/services/hooks/useAppointment';
import { generateAvatarPlaceholder, mergeNames } from '@/utils/helper';
import { capitalizeFirstLetter } from '@/utils/validation';
import { format } from 'date-fns';
import { HospitalIcon } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';

/** Avatar and name section for the appointment session. */
function SessionAvatarSection({
  seed,
  initials,
  backgroundColor,
  photoUrl,
  displayName
}: Readonly<{
  seed: string;
  initials: string;
  backgroundColor: string;
  photoUrl?: string;
  displayName: string;
}>) {
  return (
    <div className='flex flex-col items-center'>
      <div className='flex flex-col items-center'>
        <Avatar
          seed={seed}
          initials={initials}
          backgroundColor={backgroundColor}
          photoUrl={photoUrl}
          className='text-2xl'
        />
      </div>
      <h3 className='mt-2 text-center text-[20px] font-bold'>{displayName}</h3>
    </div>
  );
}

/** Session detail card with time, date, and appointment type. */
function SessionDetailInfo({
  time,
  date,
  appointmentType,
  appointmentStatus
}: Readonly<{
  time: string;
  date: string;
  appointmentType: string | null;
  appointmentStatus: string | null;
}>) {
  const t = useTranslations('common');
  const isProcessing =
    appointmentStatus === 'proposed' || appointmentStatus === 'pending';
  return (
    <div className='card bg-muted mt-4 flex flex-col border-0 p-4'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center'>
          <HospitalIcon size={24} className='text-turquoise-deep mr-2' />
          <span className='text-[12px] font-bold'>
            {t('schedule.detail_session')}
          </span>
        </div>
        {isProcessing && (
          <span className='bg-muted text-foreground rounded-full px-2 py-0.5 text-xs font-medium'>
            {t('processing')}
          </span>
        )}
      </div>
      <div className='mt-4 flex flex-col space-y-2'>
        <div className='flex justify-between text-[12px]'>
          <span className='mr-2'>{t('schedule.time')}</span>
          <span className='font-bold'>{time}</span>
        </div>
        <div className='flex justify-between text-[12px]'>
          <span className='mr-2'>{t('schedule.date')}</span>
          <span className='font-bold'>{date}</span>
        </div>
        <div className='flex justify-between text-[12px]'>
          <span className='mr-2'>{t('schedule.session_type')}</span>
          <span className='font-bold'>
            {appointmentType
              ? capitalizeFirstLetter(appointmentType)
              : t('session')}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 *
 */
export default function ScheduleDetail() {
  const t = useTranslations('common');
  const tHeader = useTranslations('page-header');
  const scheduleLabel = useNavTitle('/schedule');
  const searchParams = useSearchParams();
  const id = searchParams.get('id') ?? '';

  const { data: appointmentData, isLoading, isError } = useAppointment(id);

  const { initials, backgroundColor, displayName, time, date, seed } =
    useMemo(() => {
      if (!appointmentData) {
        return {
          displayName: '',
          initials: '',
          backgroundColor: '',
          time: '',
          date: '',
          seed: ''
        };
      }

      const name = mergeNames(
        appointmentData.practitionerName ?? [],
        appointmentData.practitionerQualification ?? undefined
      );

      const avatar = generateAvatarPlaceholder({
        id: appointmentData.practitionerId ?? undefined,
        name,
        email: appointmentData.practitionerEmail ?? undefined
      });

      const time = format(new Date(appointmentData.slotStart ?? ''), 'HH:mm');
      const date = format(
        new Date(appointmentData.slotStart ?? ''),
        'dd/MM/yyy'
      );

      return {
        displayName: name,
        initials: avatar.initials ?? '',
        backgroundColor: avatar.backgroundColor ?? '',
        seed: avatar.seed,
        time,
        date
      };
    }, [appointmentData]);

  const photoUrl = appointmentData?.practitionerPhoto?.[0]?.url;

  const title = useMemo(
    () => displayName || tHeader('title_session'),
    [displayName, tHeader]
  );
  const subtitle = appointmentData ? `${date}, ${time}` : undefined;
  const parents = useMemo<readonly Crumb[]>(
    () => [{ label: scheduleLabel, href: '/schedule' }],
    [scheduleLabel]
  );

  /** Renders appointment detail or empty/loading states. */
  const renderContent = () => {
    if (isLoading) {
      return (
        <div className='flex min-h-screen min-w-full items-center justify-center'>
          <LoadingSpinnerIcon
            width={56}
            height={56}
            className='w-full animate-spin'
          />
        </div>
      );
    }
    if (!appointmentData || isError) {
      return (
        <EmptyState
          className='py-16'
          title={t('schedule.not_found_title')}
          subtitle={t('schedule.not_found_subtitle')}
        />
      );
    }
    return (
      <>
        <SessionAvatarSection
          seed={seed}
          initials={initials}
          backgroundColor={backgroundColor}
          photoUrl={photoUrl}
          displayName={displayName}
        />

        <SessionDetailInfo
          time={time}
          date={date}
          appointmentType={appointmentData.appointmentType}
          appointmentStatus={appointmentData.appointmentStatus}
        />
      </>
    );
  };

  return (
    <>
      <AppBar subtitle={subtitle} parents={parents} />

      <ContentWraper className='flex grow flex-col p-4'>
        <PageHeading>{title}</PageHeading>
        {renderContent()}
      </ContentWraper>
    </>
  );
}
