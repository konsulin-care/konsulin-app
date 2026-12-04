'use client';

import ContentWraper from '@/components/general/content-wraper';
import PageHeader from '@/components/page-header';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import enCommon from '@/messages/en/common.json';
import { getAPI } from '@/services/api';
import type { PlanDefinition, ResearchStudy } from 'fhir/r4';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import EditResearchForm from './research-form';

/** Extract the last path segment from a FHIR reference string. */
const extractIdFromReference = (ref?: string): string | null => {
  if (!ref) return null;
  const parts = ref.split('/').filter(Boolean);
  return parts.at(-1) ?? null;
};

/**
 * Reads a flat English common key.
 *
 * @param key - Catalog key to resolve.
 * @returns The English copy, or the key when it is not a string message.
 */
function englishCopy(key: string): string {
  const value = (enCommon as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : key;
}

/**
 * Returns a common-namespace translator, falling back to the English catalog
 * when rendered outside a NextIntlClientProvider (for example isolated unit
 * tests).
 *
 * @returns A translate function for flat common catalog keys.
 */
function useCommonCopy(): (key: string) => string {
  let translate: ((key: string) => string) | undefined;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- optional provider: isolated unit renders fall back to the English catalog
    translate = useTranslations('common');
  } catch {
    translate = undefined;
  }
  return (key: string): string => {
    if (!translate) return englishCopy(key);
    return translate(key);
  };
}

/** Edit page for an existing research study. */
export default function EditPage() {
  const t = useCommonCopy();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state: authState, isLoading } = useAuth();
  const studyId = searchParams.get('id');

  const role = authState?.userInfo?.role_name;
  const isResearcher = role === Roles.Researcher;

  const [study, setStudy] = useState<ResearchStudy | null>(null);
  const [planDefinitions, setPlanDefinitions] = useState<PlanDefinition[]>([]);
  const [fetchError, setFetchError] = useState(false);
  const [isFetching, setIsFetching] = useState(false);

  useEffect(() => {
    if (!isLoading && !isResearcher) {
      router.push('/');
    }
  }, [isLoading, isResearcher, router]);

  useEffect(() => {
    if (!studyId || !isResearcher) return;

    /** Fetch the current study and its linked PlanDefinitions from the FHIR API. */
    const fetchStudy = async () => {
      setIsFetching(true);
      try {
        const API = await getAPI();
        const studyRes = await API.get<ResearchStudy>(
          `/fhir/ResearchStudy/${studyId}`
        );
        setStudy(studyRes.data);

        const planRefs = studyRes.data.protocol ?? [];
        const planFetches = await Promise.all(
          planRefs.map(async ref => {
            const planId = extractIdFromReference(ref.reference);
            if (!planId) return null;
            try {
              const planRes = await API.get<PlanDefinition>(
                `/fhir/PlanDefinition/${planId}`
              );
              return planRes.data;
            } catch {
              return null;
            }
          })
        );
        setPlanDefinitions(
          planFetches.filter((p): p is PlanDefinition => p !== null)
        );
      } catch {
        setFetchError(true);
      } finally {
        setIsFetching(false);
      }
    };

    void fetchStudy();
  }, [studyId, isResearcher]);

  if (isLoading || !isResearcher) {
    return null;
  }

  if (!studyId) {
    return null;
  }

  if (fetchError) {
    return (
      <>
        <PageHeader />
        <ContentWraper className='pt-4'>
          <div className='px-4'>
            <p className='text-foreground text-sm'>{t('result_not_found')}</p>
          </div>
        </ContentWraper>
      </>
    );
  }

  if (isFetching || !study) {
    return (
      <>
        <PageHeader />
        <ContentWraper className='pt-4'>
          <div className='px-4'>
            <p className='text-muted-foreground text-sm'>{t('loading')}</p>
          </div>
        </ContentWraper>
      </>
    );
  }

  return (
    <>
      <PageHeader />
      <ContentWraper className='pt-4'>
        <div className='px-4'>
          <EditResearchForm study={study} planDefinitions={planDefinitions} />
        </div>
      </ContentWraper>
    </>
  );
}
