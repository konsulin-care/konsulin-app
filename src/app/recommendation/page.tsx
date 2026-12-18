'use client';

import {
  AppBar,
  PageHeading,
  useNavTitle,
  type Crumb
} from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import { LoadingSpinnerIcon } from '@/components/icons';
import { PractitionerCard } from '@/components/practitioner/practitioner-card';
import ScreeningDrawer from '@/components/screening-drawer';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useRecommendationResult } from '@/context/recommendationContext';
import { SPECIALTY_LABELS } from '@/data/specialty-resolution';
import { useTranslations } from '@/i18n';
import { useRecommendations } from '@/services/recommendations';
import type { InterviewResult } from '@/types/recommendation-interview';
import {
  buildRecommendationParams,
  readLastInterviewResult
} from '@/utils/recommendation-interview';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Empty-state: prompt the user to complete a screening before
 * any recommendations can be loaded.
 */
function NoRecommendationsPrompt({
  onOpenDrawer
}: Readonly<{ onOpenDrawer: () => void }>) {
  const t = useTranslations('common');
  return (
    <div className='flex min-h-[300px] flex-col items-center justify-center gap-3 px-6 text-center'>
      <Sparkles className='text-turquoise-deep h-6 w-6' aria-hidden='true' />
      <p className='text-charcoal-700 text-sm font-medium'>
        {t('recommendation.screening_title')}
      </p>
      <p className='text-muted-foreground text-xs'>
        {t('recommendation.screening_hint')}
      </p>
      <Button
        variant='default'
        onClick={onOpenDrawer}
        className='bg-primary text-primary-foreground'
      >
        {t('recommendation.start_screening')}
      </Button>
    </div>
  );
}

/**
 * Allowed roles for the recommendation page.
 * Only guests and patients should access recommendations.
 */
const ALLOWED_ROLES = new Set([Roles.Guest, Roles.Patient]);

/**
 * Recommendation page — shows practitioner matches for a completed screening.
 * Only accessible by guest and patient roles.
 */
export default function RecommendationPage() {
  const t = useTranslations('common');
  const tHeader = useTranslations('page-header');
  const homeLabel = useNavTitle('/');
  const router = useRouter();
  const { state } = useAuth();
  const { result: savedResult, setResult } = useRecommendationResult();
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const queryClient = useQueryClient();

  // Track the latest published result so hydration never overwrites a value
  // already set by the FAB while the async IndexedDB read is in flight.
  const latestResultRef = useRef(savedResult);
  latestResultRef.current = savedResult;

  // Access control: redirect non-patient/non-guest users
  useEffect(() => {
    const role = state?.userInfo?.role_name;
    if (role != null && !ALLOWED_ROLES.has(role as 'Patient' | 'Guest')) {
      router.replace('/');
    }
  }, [state, router]);

  // Hydrate from IndexedDB once on mount for direct visits (never overwrites a
  // result already published to the shared context by the FAB).
  useEffect(() => {
    let active = true;
    // prettier-ignore
    void (async () => { // skipcq: JS-0098 — void correctly marks unawaited promise
      try {
        const stored = await readLastInterviewResult();
        if (active && !latestResultRef.current && stored) setResult(stored);
      } catch {
        /* ignore */
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [setResult]);

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(
    null
  );

  const params = savedResult
    ? buildRecommendationParams(savedResult, coords?.lat, coords?.lon)
    : null;

  const { data, isLoading, isError, refetch } = useRecommendations(params);

  const recommendations = data?.recommendations ?? [];
  const specialty = savedResult?.specialty ?? '';
  const specialtyLabel = SPECIALTY_LABELS[specialty] ?? specialty;
  const parents: Crumb[] = [{ label: homeLabel, href: '/' }];
  const title = tHeader('recommended');

  const handleComplete = useCallback(
    (completedResult: InterviewResult, lat?: number, lon?: number) => {
      setResult(completedResult);
      if (lat !== undefined && lon !== undefined) {
        setCoords({ lat, lon });
      }
      setDrawerOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['recommendations'] }); // skipcq: JS-0098 — fire-and-forget cache invalidation
    },
    [queryClient, setResult]
  );

  if (loading) {
    return (
      <>
        <AppBar subtitle={specialtyLabel} parents={parents} />
        <ContentWraper className='flex grow flex-col p-4'>
          <PageHeading>{title}</PageHeading>
          <Skeleton className='mb-4 h-6 w-40' />
          <Skeleton className='h-[200px] w-full rounded-xl' />
        </ContentWraper>
      </>
    );
  }

  return (
    <>
      <AppBar subtitle={specialtyLabel} parents={parents} />

      <ContentWraper className='flex grow flex-col p-4'>
        <PageHeading>{title}</PageHeading>
        {!savedResult && (
          <NoRecommendationsPrompt onOpenDrawer={() => setDrawerOpen(true)} />
        )}

        {savedResult && renderBody()}
      </ContentWraper>

      <ScreeningDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onComplete={handleComplete}
      />
    </>
  );

  function renderBody() {
    // skipcq: JS-D1001 — self-explanatory render helper
    if (isLoading) {
      return (
        <div className='flex min-h-[300px] items-center justify-center'>
          <LoadingSpinnerIcon
            width={40}
            height={40}
            className='w-full animate-spin'
          />
        </div>
      );
    }
    if (isError) {
      return (
        <div className='flex min-h-[300px] flex-col items-center justify-center gap-3 text-center'>
          <p className='text-danger text-sm'>
            {t('recommendation.load_failed')}
          </p>
          <Button
            variant='outline'
            onClick={() => {
              void refetch(); // skipcq: JS-0098 — fire-and-forget refetch
            }}
          >
            {t('recommendation.retry')}
          </Button>
        </div>
      );
    }
    if (recommendations.length === 0) {
      return (
        <div className='flex min-h-[300px] items-center justify-center'>
          <p className='text-muted-foreground text-sm'>
            {t('recommendation.no_recommendation')}
          </p>
        </div>
      );
    }
    return (
      <div className='mt-4 flex flex-col gap-3 pb-6'>
        {recommendations.map(recommendation => (
          <PractitionerCard
            key={recommendation.practitionerRoleId}
            id={recommendation.practitionerId}
            practitionerName={recommendation.practitionerName}
            photoUrl={recommendation.practitionerPhoto}
            specialties={recommendation.specialties}
            healthcareServiceNames={[recommendation.healthcareServiceName]}
            practitionerRoleId={recommendation.practitionerRoleId}
            href={`/practitioner/availability?id=${recommendation.practitionerRoleId}&service=${recommendation.healthcareServiceId}`}
          />
        ))}
      </div>
    );
  }
}
