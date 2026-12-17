'use client';

import Notfound from '@/app/not-found';
import { useNavTitle, type Crumb } from '@/components/app-bar';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { useSearchParams } from 'next/navigation';
import RecordDetail from './record-detail';
import RecordEdit from './record-edit';
import RecordTimeline from './record-timeline';

/**
 * Build the detail view's ancestor crumbs for the app bar.
 *
 * @param paramPatientId - Patient id from the query string, or null for self-view.
 * @param recordLabel - Translated records label.
 * @param scheduleLabel - Translated schedule label.
 * @returns Ordered crumbs, root first.
 */
function buildDetailParents(
  paramPatientId: string | null,
  recordLabel: string,
  scheduleLabel: string
): Crumb[] {
  const recordHref = paramPatientId
    ? `/record?id=${paramPatientId}`
    : '/record';
  const recordCrumb: Crumb = { label: recordLabel, href: recordHref };
  if (!paramPatientId) return [recordCrumb];
  return [{ label: scheduleLabel, href: '/schedule' }, recordCrumb];
}

/** Compute timeline ancestors — Schedule when a practitioner views a patient record. */
function computeTimelineParents(
  paramPatientId: string | null,
  scheduleLabel: string
): Crumb[] | undefined {
  return paramPatientId
    ? [{ label: scheduleLabel, href: '/schedule' }]
    : undefined;
}

/**
 * Record page route handler.
 *
 * URL scheme:
 *   /record                              → patient's own timeline
 *   /record?id=<patientId>               → practitioner's patient timeline
 *   /record?id=<patientId>&view=<resourceType>/<resource-id>  → detail view
 *   /record?edit=<resourceType>/<resource-id>                → edit form
 */
export default function RecordPage() {
  const searchParams = useSearchParams();
  const { state: authState, isLoading: isAuthLoading } = useAuth();
  const t = useTranslations('common');
  const scheduleLabel = useNavTitle('/schedule');

  const paramPatientId = searchParams.get('id');
  const view = searchParams.get('view');
  const edit = searchParams.get('edit');

  // Resolve patientId: URL param takes precedence, fall back to auth context
  const patientId =
    paramPatientId ??
    (authState.userInfo?.role_name === Roles.Patient
      ? authState.userInfo?.fhirId
      : null);

  // Detail view: requires patient context + view param
  if (patientId && view) {
    const [resourceType, resourceId] = view.split('/');
    const parents = buildDetailParents(
      paramPatientId,
      t('record.title'),
      scheduleLabel
    );

    return (
      <RecordDetail
        resourceType={resourceType ?? ''}
        resourceId={resourceId ?? ''}
        parents={parents}
      />
    );
  }

  // Edit view: requires patient context + edit param
  if (patientId && edit) {
    const [resourceType, resourceId] = edit.split('/');

    return (
      <RecordEdit
        resourceType={resourceType ?? ''}
        resourceId={resourceId ?? ''}
      />
    );
  }

  // Timeline view: requires patient context
  if (patientId) {
    return (
      <RecordTimeline
        patientId={patientId}
        parents={computeTimelineParents(paramPatientId, scheduleLabel)}
      />
    );
  }

  // Still loading auth — show nothing yet
  if (isAuthLoading) {
    return null;
  }

  // No patient context available
  return <Notfound />;
}
