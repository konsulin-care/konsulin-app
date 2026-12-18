'use client';

import { AppBar, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import PageLayout from '@/components/page-layout';
import { useStudyById } from '@/services/api/research-study';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import StudyView from './study-view';

/** Study page route: one study with its take-part block. */
export default function StudyRoute() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const { data } = useStudyById(id);
  const studiesTitle = useNavTitle('/studies', 'studies_title');
  const parents = [{ label: studiesTitle, href: '/studies' }];

  return (
    <PageLayout variant='wide'>
      <AppBar subtitle={data?.study.sponsor?.display} parents={parents} />
      <ContentWraper className='pt-4'>
        <div className='px-4 pb-28 md:pb-8'>
          <Suspense fallback={null}>
            <StudyView />
          </Suspense>
        </div>
      </ContentWraper>
    </PageLayout>
  );
}
