'use client';

import CardLoader from '@/components/general/card-loader';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { useResearcherDashboard } from '@/services/api/researcher';
import { FlaskConical } from 'lucide-react';

/** Stat card displaying a single metric. */
function StatCard({
  label,
  value,
  isError
}: Readonly<{ label: string; value: number | string; isError: boolean }>) {
  return (
    <div className='card flex items-center gap-4 p-4'>
      <div className='bg-accent flex h-[48px] w-[48px] items-center justify-center rounded-full'>
        <FlaskConical className='text-turquoise-deep' />
      </div>
      <div>
        <div className='text-[24px] font-bold'>{isError ? '-' : value}</div>
        <div className='text-muted-foreground text-[12px]'>{label}</div>
      </div>
    </div>
  );
}

/** Researcher home dashboard showing managed studies and stats. */
export default function ResearcherDashboard() {
  const t = useTranslations('home');
  const { state: authState, isLoading: isAuthLoading } = useAuth();
  const practitionerId = authState?.userInfo?.fhirId;

  const { data, isLoading, isError, refetch } =
    useResearcherDashboard(practitionerId);

  const loading = isAuthLoading || isLoading;

  if (loading) {
    return (
      <div className='p-4'>
        <Skeleton className='mb-4 h-[100px] w-full bg-[hsl(210,40%,96.1%)]' />
        <CardLoader item={2} height='h-[80px]' />
      </div>
    );
  }

  const studies = data?.studies ?? [];
  const totalParticipants = data?.totalParticipants ?? 0;
  const activeBatches = studies.filter(s => s.currentBatch !== null).length;

  return (
    <>
      {/* Stat cards */}
      <div className='flex flex-col gap-4 p-4'>
        <StatCard
          label={t('ongoing_studies')}
          value={studies.length}
          isError={isError}
        />
        <StatCard
          label={t('total_participants')}
          value={totalParticipants}
          isError={isError}
        />
        <StatCard
          label={t('active_batches')}
          value={activeBatches}
          isError={isError}
        />
      </div>

      {isError && (
        <div className='px-4 pb-4'>
          <button
            type='button'
            onClick={() => {
              void refetch(); // skipcq: JS-0098 — fire-and-forget refetch
            }}
            className='text-turquoise-deep border-border w-full rounded-lg border py-2 text-[12px]'
          >
            {t('load_research_fail')}
          </button>
        </div>
      )}
    </>
  );
}
