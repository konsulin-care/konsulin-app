'use client';

import Notfound from '@/app/not-found';
import { AppBar, PageHeading, type Crumb } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import ModalQr from '@/components/general/modal-qr';
import { LoadingSpinnerIcon } from '@/components/icons';
import { useAuth } from '@/context/auth/authContext';
import { useFab } from '@/context/fabContext';
import { useRecordDetail } from '@/hooks/useRecordDetail';
import { useFormatter, useTranslations } from '@/i18n';
import type { Money, Observation } from 'fhir/r4';
import { PenLine, Repeat2, Share2, Sparkles, UsersIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import {
  isPatientJournal,
  isSoapNote,
  RESOURCE_RENDERERS
} from './record-renderers';
import ReportPaymentDrawer from './report-payment-drawer';
type Props = {
  readonly resourceType: string;
  readonly resourceId: string;
  readonly parents?: readonly Crumb[];
};

/** Compute the display name from auth state. */
function computeDisplayName(authState: {
  userInfo?: { fullname?: string; email?: string };
}): string | undefined {
  const fullname = authState?.userInfo?.fullname;
  if (fullname && fullname.trim() !== '-') return fullname;
  return authState?.userInfo?.email;
}

/** Render a bar showing the authenticated patient's display name. */
function PatientIdentityBar({
  authState
}: Readonly<{
  authState: {
    isAuthenticated?: boolean;
    userInfo?: { fullname?: string; email?: string };
  };
}>) {
  if (!authState?.isAuthenticated) return null;
  const displayName = computeDisplayName(authState);
  if (!displayName) return null;
  return (
    <div className='mb-4 flex items-center rounded-xl border p-4'>
      <UsersIcon className='mr-[10px] shrink-0' color='hsla(220,9%,19%,0.4)' />
      <div className='text-foreground text-sm font-medium'>{displayName}</div>
    </div>
  );
}
/** Resolve the record's effective or authored date string, when present. */
function resolveRecordDate(
  data: Record<string, unknown> | undefined
): string | undefined {
  const effective = data?.effectiveDateTime;
  if (typeof effective === 'string') return effective;
  const authored = data?.authored;
  return typeof authored === 'string' ? authored : undefined;
}
/**
 * Renders a record detail view with its app bar and resource renderer.
 *
 * @param props.resourceType - FHIR resource type of the record.
 * @param props.resourceId - FHIR resource identifier of the record.
 * @param props.parents - Ancestor navigation crumbs for the app bar.
 * @returns The record detail page.
 */
export default function RecordDetail({
  resourceType,
  resourceId,
  parents
}: Props) {
  const { data, isLoading, error } = useRecordDetail(
    resourceType,
    resourceId || null
  );
  const { state: authState } = useAuth();
  const t = useTranslations('page-header');
  const format = useFormatter();

  const [dynamicTitle, setDynamicTitle] = useState<string | null>(null);
  const [currentLocation, setCurrentLocation] = useState<string>('');
  const [qrOpen, setQrOpen] = useState(false);
  const [reportFee, setReportFee] = useState<Money | null>(null);
  const [payOpen, setPayOpen] = useState(false);

  const router = useRouter();
  const { dispatch } = useFab();

  const handlePractitionerNameChange = useCallback((name: string) => {
    setDynamicTitle(name);
  }, []);

  // Capture current URL for sharing
  useEffect(() => {
    setCurrentLocation(window.location.href);
  }, []);

  /** Share the current record via Web Share API, falling back to the QR dialog. */
  const handleShare = useCallback(() => {
    const shareUrl = currentLocation || window.location.href;
    if (typeof navigator.share === 'function') {
      navigator.share({ url: shareUrl }).catch(() => {
        /* user cancelled — do nothing */
      });
    } else {
      setQrOpen(true);
    }
  }, [currentLocation]);

  // Check if resource is the current patient's own journal
  const isOwnJournal = useMemo(() => {
    if (data?.resourceType !== 'Observation') return false;
    const obs = data as unknown as Observation;
    if (!isPatientJournal(obs)) return false;
    const patientRef = `Patient/${authState.userInfo?.fhirId}`;
    return obs.subject?.reference === patientRef;
  }, [data, authState.userInfo?.fhirId]);

  // Set FAB state: edit for own journals, Get Report for paid assessments, share otherwise
  useEffect(() => {
    const isNonOwnJournal =
      data?.resourceType === 'Observation' &&
      !isOwnJournal &&
      isPatientJournal(data as unknown as Observation);
    const isPaidAssessment =
      data?.resourceType === 'QuestionnaireResponse' &&
      !isSoapNote(data) &&
      authState.isAuthenticated &&
      reportFee !== null;

    if (!data || error || isNonOwnJournal) {
      dispatch({ type: 'SET_ACTION', config: null });
      dispatch({ type: 'SET_MENU', config: null });
    } else if (isOwnJournal) {
      dispatch({
        type: 'SET_ACTION',
        config: {
          label: 'Edit',
          icon: PenLine,
          onAction: () => router.push(`/record?edit=Observation/${resourceId}`),
          isSaving: false,
          variant: 'primary',
          secondary: [
            { label: 'Share Record', icon: Share2, onAction: handleShare }
          ]
        }
      });
      dispatch({ type: 'SET_MENU', config: null });
    } else if (isPaidAssessment) {
      // Paid assessment report — FAB opens the payment drawer
      dispatch({ type: 'SET_MENU', config: null });
      dispatch({
        type: 'SET_ACTION',
        config: {
          label: 'Get Report',
          icon: Sparkles,
          onAction: () => setPayOpen(true),
          isSaving: false,
          variant: 'primary',
          secondary: [
            { label: 'Share Record', icon: Share2, onAction: handleShare }
          ]
        }
      });
    } else {
      // Other resources — share record
      dispatch({ type: 'SET_MENU', config: null });
      dispatch({
        type: 'SET_ACTION',
        config: {
          label: 'Share Record',
          icon: Repeat2,
          onAction: handleShare,
          isSaving: false,
          variant: 'primary'
        }
      });
    }

    return () => {
      dispatch({ type: 'SET_ACTION', config: null });
      dispatch({ type: 'SET_MENU', config: null });
    };
  }, [
    data,
    error,
    isOwnJournal,
    dispatch,
    currentLocation,
    resourceId,
    router,
    reportFee,
    authState.isAuthenticated,
    handleShare
  ]);

  // Invalid props
  if (!resourceType || !resourceId) {
    return <Notfound />;
  }

  // Loading state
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
  // Error or no data after loading
  if (error || !data) {
    return <Notfound />;
  }

  const title = dynamicTitle
    ? t('title_notes_from', { name: dynamicTitle })
    : t('title_record_detail');
  const recordDate = resolveRecordDate(data);
  const parsedDate = recordDate ? new Date(recordDate) : null;
  const subtitle =
    parsedDate && !Number.isNaN(parsedDate.getTime())
      ? format.dateTime(parsedDate, { dateStyle: 'medium' })
      : undefined;

  /** Render the appropriate sub-component based on resource type. */
  const renderContent = (): ReactNode => {
    const renderer = RESOURCE_RENDERERS.get(data.resourceType as string);
    return renderer ? (
      renderer({
        resourceId,
        data,
        onTitleChange: setDynamicTitle,
        onPractitionerNameChange: handlePractitionerNameChange,
        onFeeChange: setReportFee
      })
    ) : (
      <Notfound />
    );
  };

  return (
    <>
      <AppBar subtitle={subtitle} parents={parents} />
      <ContentWraper className='flex grow flex-col space-y-4 p-4'>
        <PageHeading>{title}</PageHeading>
        <PatientIdentityBar authState={authState} />
        {renderContent()}
      </ContentWraper>
      <ModalQr value={currentLocation} open={qrOpen} onOpenChange={setQrOpen} />
      {reportFee !== null && (
        <ReportPaymentDrawer
          open={payOpen}
          onOpenChange={setPayOpen}
          fee={reportFee}
        />
      )}
    </>
  );
}
