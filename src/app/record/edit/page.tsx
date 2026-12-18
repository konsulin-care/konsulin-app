'use client';

import EditSoap from '@/app/assessments/soap/edit-soap';
import Notfound from '@/app/not-found';
import { AppBar, PageHeading, type Crumb } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import EditJournal from '@/components/journal/edit';
import { useTranslations } from '@/i18n';
import { useSearchParams } from 'next/navigation';

/**
 * Render the record edit page for the category supplied in the query string.
 *
 * Categories 3 and 4 edit SOAP reports and journals respectively; other valid
 * categories fall back to the generic edit record title.
 */
export default function EditRecordDetail() {
  const searchParams = useSearchParams();
  const commonT = useTranslations('common');
  const headerT = useTranslations('page-header');
  const id = searchParams.get('id') ?? '';
  const category = Number(searchParams.get('category'));
  const titleParam = searchParams.get('title');

  /** Returns page title based on record category. */
  const pageTitle = (category: number) => {
    switch (category) {
      case 3: {
        return headerT('title_soap_report');
      }
      case 4: {
        return headerT('title_journaling');
      }
      default: {
        return headerT('title_edit_record');
      }
    }
  };

  const isValidCategory = [1, 2, 3, 4].includes(category);

  if (!isValidCategory) {
    return <Notfound />;
  }

  const parents: Crumb[] = [
    { label: commonT('record.title'), href: '/record' }
  ];

  /** Renders the edit form based on record category. */
  const renderContent = (category: number) => {
    switch (category) {
      case 3: {
        return <EditSoap soapId={id} title={titleParam} />;
      }
      case 4: {
        return <EditJournal journalId={id} />;
      }
      default: {
        return null;
      }
    }
  };

  return (
    <>
      <AppBar parents={parents} />
      <ContentWraper className='flex grow flex-col space-y-4 p-4'>
        <PageHeading>{pageTitle(category)}</PageHeading>
        {renderContent(category)}
      </ContentWraper>
    </>
  );
}
