'use client';

import { AppBar, useNavTitle, type Crumb } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import { LoadingSpinnerIcon } from '@/components/icons';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { usePractitionerRoleHealthcareServices } from '@/services/clinic-practitioners';
import { getServiceDuration } from '@/utils/fhir/service-duration';
import { isOwnedRole } from '@/utils/practitioner-ownership';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import PractitionerAvailability from '../practitioner-availability';
import PractitionerRoleManagementShell from '../role-management-shell';

/**
 * Availability route — role-aware dispatch.
 *
 * - ClinicAdmin: availability + services management shell
 * - Practitioner: same shell, but gated by role ownership
 * - Patient: page variant of PractitionerAvailability with dynamic duration
 */
export default function AvailabilityPage() {
  const t = useTranslations('common');
  const searchParams = useSearchParams();
  const id = searchParams.get('id') ?? '';
  const serviceId = searchParams.get('service') ?? '';
  const { state: authState, isLoading: isAuthLoading } = useAuth();
  const practitionerLabel = useNavTitle(
    '/practitioner',
    'title_manage_practitioners'
  );

  const { data: services, isLoading: isServicesLoading } =
    usePractitionerRoleHealthcareServices(id);

  // Extract duration from the selected healthcare service
  const serviceDuration = useMemo(() => {
    if (!services || services.length === 0) return 60;
    const selectedService = serviceId
      ? services.find((s: { id?: string }) => s.id === serviceId)
      : services[0];
    if (!selectedService) return 60;
    return getServiceDuration(selectedService) ?? 60;
  }, [services, serviceId]);

  // Extract selected service name for display
  const selectedServiceName = useMemo(() => {
    if (!services || services.length === 0) return '';
    const selectedService = serviceId
      ? services.find((s: { id?: string }) => s.id === serviceId)
      : services[0];
    return selectedService?.name ?? '';
  }, [services, serviceId]);

  const parents = useMemo<readonly Crumb[]>(
    () => [{ label: practitionerLabel, href: '/practitioner' }],
    [practitionerLabel]
  );

  if (isAuthLoading) {
    return (
      <div className='flex min-h-[40vh] items-center justify-center'>
        <LoadingSpinnerIcon
          width={56}
          height={56}
          className='w-full animate-spin'
        />
      </div>
    );
  }

  const role = authState?.userInfo?.role_name;

  if (!id) {
    return (
      <>
        <AppBar
          title={t('practitioner.tab_availability')}
          subtitle={selectedServiceName || undefined}
          parents={parents}
        />
        <ContentWraper className='flex grow flex-col p-4'>
          <div className='text-muted-foreground flex min-h-[30vh] items-center justify-center text-sm'>
            {t('practitioner.no_practitioner_selected')}
          </div>
        </ContentWraper>
      </>
    );
  }

  /** Render availability + services management shell (admin / practitioner). */
  const renderManagementShell = () => (
    <>
      <AppBar
        title={t('practitioner.manage_availability')}
        subtitle={selectedServiceName || undefined}
        parents={parents}
      />
      <ContentWraper className='flex grow flex-col p-4'>
        <PractitionerRoleManagementShell practitionerRoleId={id} />
      </ContentWraper>
    </>
  );

  /** Render patient-facing availability calendar with dynamic duration. */
  const renderPatientView = () => (
    <>
      <AppBar
        title={t('practitioner.tab_availability')}
        subtitle={selectedServiceName || undefined}
        parents={parents}
      />
      <ContentWraper className='flex grow flex-col p-4'>
        {isServicesLoading ? (
          <div className='flex min-h-[30vh] items-center justify-center'>
            <LoadingSpinnerIcon
              width={40}
              height={40}
              className='w-full animate-spin'
            />
          </div>
        ) : (
          <PractitionerAvailability
            variant='page'
            practitionerRoleId={id}
            durationMinutes={serviceDuration}
            healthcareServiceId={serviceId}
            healthcareServiceName={selectedServiceName}
          />
        )}
      </ContentWraper>
    </>
  );

  if (role === Roles.ClinicAdmin) {
    return renderManagementShell();
  }

  if (role === Roles.Practitioner) {
    if (!isOwnedRole(id)) {
      return (
        <>
          <AppBar
            title={t('practitioner.tab_availability')}
            subtitle={selectedServiceName || undefined}
            parents={parents}
          />
          <ContentWraper className='flex grow flex-col p-4'>
            <div className='text-danger flex min-h-[30vh] items-center justify-center text-sm'>
              {t('practitioner.not_authorized')}
            </div>
          </ContentWraper>
        </>
      );
    }
    return renderManagementShell();
  }

  // Patient
  return renderPatientView();
}
