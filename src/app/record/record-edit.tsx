'use client';

import Notfound from '@/app/not-found';
import { AppBar, PageHeading, type Crumb } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import EditJournal from '@/components/journal/edit';
import { useTranslations } from '@/i18n';

type Props = {
  readonly resourceType: string;
  readonly resourceId: string;
};

/**
 * Record edit route dispatcher.
 *
 * Renders the appropriate edit form based on resource type.
 * Follows the same pattern as /record?view= for consistency.
 */
export default function RecordEdit({ resourceType, resourceId }: Props) {
  const commonT = useTranslations('common');
  const headerT = useTranslations('page-header');

  if (!resourceType || !resourceId) {
    return <Notfound />;
  }

  const parents: Crumb[] = [
    { label: commonT('record.title'), href: '/record' },
    {
      label: headerT('title_record_detail'),
      href: `/record?view=${resourceType}/${resourceId}`
    }
  ];

  /** Render the edit form for the given resource type. */
  const renderEdit = () => {
    if (resourceType === 'Observation') {
      return <EditJournal journalId={resourceId} />;
    }

    return <Notfound />;
  };

  return (
    <>
      <AppBar parents={parents} />
      <ContentWraper className='flex grow flex-col space-y-4 p-4'>
        <PageHeading>{headerT('title_edit_record')}</PageHeading>
        {renderEdit()}
      </ContentWraper>
    </>
  );
}
