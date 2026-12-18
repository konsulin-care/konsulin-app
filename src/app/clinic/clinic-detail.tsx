'use client';

import { AppBar, PageHeading } from '@/components/app-bar';
import ClinicPractitionersView from '@/components/clinic/clinic-practitioners-view';
import EditLocationDrawer from '@/components/clinic/edit-location-drawer';
import CardLoader from '@/components/general/card-loader';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { useClinicLocationPractitioners } from '@/services/clinic-locations';
import { useRouter, useSearchParams } from 'next/navigation';

/** Clinic detail page — shows practitioners or admin edit drawer. */
export default function ClinicDetail() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const headerT = useTranslations('page-header');
  const id = searchParams.get('id') ?? '';
  const { state: authState } = useAuth();
  const role = authState.userInfo.role_name ?? '';
  const isAdmin = role === 'Clinic Admin';
  const parents = [{ label: headerT('book_session'), href: '/clinic' }];

  // Always call hook at top level
  const {
    data: entries,
    isLoading,
    isFetching
  } = useClinicLocationPractitioners(id);

  if (isAdmin && id) {
    return (
      <>
        <AppBar parents={parents} />
        <div className='px-4 pt-4'>
          <PageHeading>{headerT('title_clinic')}</PageHeading>
        </div>
        <EditLocationDrawer
          locationId={id}
          onClose={() => router.push('/clinic')}
        />
      </>
    );
  }

  if (isLoading || isFetching) {
    return (
      <>
        <AppBar parents={parents} />
        <div className='px-4 pt-4'>
          <PageHeading>{headerT('title_clinic')}</PageHeading>
        </div>
        <CardLoader />
      </>
    );
  }

  return (
    <ClinicPractitionersView
      entries={entries}
      isLoading={isLoading}
      isFetching={isFetching}
    />
  );
}
