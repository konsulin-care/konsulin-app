'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import PageLayout from '@/components/page-layout';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { FORM_PAGES, parseFormPage } from '../form-pages';
import ResearchForm from './research-form';

/** Registration page for creating new research studies. */
export default function RegisterPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('page-header');
  const homeTitle = useNavTitle('/');
  const { state: authState, isLoading } = useAuth();

  const role = authState?.userInfo?.role_name;
  const isResearcher = role === Roles.Researcher;

  useEffect(() => {
    if (!isLoading && !isResearcher) {
      router.push('/');
    }
  }, [isLoading, isResearcher, router]);

  if (isLoading || !isResearcher) {
    return null;
  }

  const currentPage = parseFormPage(searchParams.get('page'));

  return (
    <PageLayout variant='wide'>
      <AppBar
        subtitle={t('subtitle_step', {
          current: FORM_PAGES.indexOf(currentPage) + 1,
          total: FORM_PAGES.length
        })}
        parents={[{ label: homeTitle, href: '/' }]}
      />
      <ContentWraper className='pt-4'>
        <PageHeading className='px-4'>{t('title_new_study')}</PageHeading>
        <div className='px-4'>
          <ResearchForm />
        </div>
      </ContentWraper>
    </PageLayout>
  );
}
