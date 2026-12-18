'use client';

import { PageHeading, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import { normalizePathname } from '@/components/page-header-utils';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { usePathname } from 'next/navigation';
import HomeContentAdmin from './home-content-admin';
import HomeContentGuest from './home-content-guest';
import HomeContentPatient from './home-content-patient';
import PractitionerDashboard from './practitioner-dashboard';
import ResearcherDashboard from './researcher-dashboard';

/**
 * Renders the shared home and dashboard body with its page heading and
 * role-specific dashboard content.
 *
 * @returns The role home body for the current authenticated role.
 */
export default function HomeContent() {
  const t = useTranslations('home');
  const headerT = useTranslations('page-header');
  const { state: authState } = useAuth();
  const pathname = normalizePathname(usePathname() ?? '/');
  const homeTitle = useNavTitle('/');
  const title = pathname === '/dashboard' ? headerT('dashboard') : homeTitle;

  return (
    <ContentWraper
      className={
        authState.userInfo.role_name === Roles.Guest
          ? 'min-h-0 pb-4'
          : undefined
      }
    >
      <PageHeading className='px-4 pt-4 pb-2'>{title}</PageHeading>
      {authState.userInfo.role_name === Roles.Guest && <HomeContentGuest />}
      {authState.userInfo.role_name === Roles.Patient && <HomeContentPatient />}
      {authState.userInfo.role_name === Roles.Practitioner && (
        <PractitionerDashboard />
      )}
      {authState.userInfo.role_name === Roles.ClinicAdmin && (
        <HomeContentAdmin />
      )}
      {authState.userInfo.role_name === Roles.Researcher && (
        <ResearcherDashboard />
      )}
      {authState.userInfo.role_name &&
        !(Object.values(Roles) as string[]).includes(
          authState.userInfo.role_name
        ) && (
          <div className='text-muted-foreground flex min-h-[40vh] items-center justify-center p-4 text-center'>
            {t('unable_load_role')}
          </div>
        )}
    </ContentWraper>
  );
}
