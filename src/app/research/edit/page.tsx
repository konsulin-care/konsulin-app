'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import PageLayout from '@/components/page-layout';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import enCommon from '@/messages/en/common.json';
import enResearch from '@/messages/en/research.json';
import { fetchFhirResource } from '@/services/api/fhir-read';
import { useResearcherRoles } from '@/services/api/researcher-roles';
import type { PlanDefinition, ResearchStudy } from 'fhir/r4';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FORM_PAGES, parseFormPage } from '../form-pages';
import { isStudyPrincipalInvestigator } from './pi-guard';
import EditResearchForm from './research-form';

/** Extract the last path segment from a FHIR reference string. */
const extractIdFromReference = (ref?: string): string | null => {
  if (!ref) return null;
  const parts = ref.split('/').filter(Boolean);
  return parts.at(-1) ?? null;
};

/**
 * Reads a catalog key from a message bundle, following dotted segments.
 *
 * @param catalog - Namespace message bundle.
 * @param key - Dotted catalog key to resolve.
 * @returns The English copy, or the key when it is not a string message.
 */
function englishCopy(catalog: Record<string, unknown>, key: string): string {
  let node: unknown = catalog;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return key;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : key;
}

/** Translator pair for the common and research namespaces. */
interface EditCopy {
  common: (key: string) => string;
  research: (key: string) => string;
}

/**
 * Returns common and research translators, falling back to the English
 * catalogs when rendered outside a NextIntlClientProvider (for example
 * isolated unit tests).
 *
 * @returns Translate functions for common and research catalog keys.
 */
function useEditCopy(): EditCopy {
  let translate: ((key: string) => string) | undefined;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- optional provider: isolated unit renders fall back to the English catalog
    translate = useTranslations();
  } catch {
    translate = undefined;
  }
  return {
    common: (key: string): string =>
      translate ? translate(`common.${key}`) : englishCopy(enCommon, key),
    research: (key: string): string =>
      translate ? translate(`research.${key}`) : englishCopy(enResearch, key)
  };
}

/** Edit page for an existing research study. */
export default function EditPage() {
  const { common: t, research: tResearch } = useEditCopy();
  const tHeader = useTranslations('page-header');
  const router = useRouter();
  const searchParams = useSearchParams();
  const homeTitle = useNavTitle('/');
  const { state: authState, isLoading } = useAuth();
  const studyId = searchParams.get('id');

  const role = authState?.userInfo?.role_name;
  const isResearcher = role === Roles.Researcher;
  const fhirId = authState?.userInfo?.fhirId;
  const { data: researcherRoles = [], isLoading: rolesLoading } =
    useResearcherRoles(fhirId);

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
        const studyData = await fetchFhirResource<ResearchStudy>(
          `/fhir/ResearchStudy/${studyId}`
        );
        setStudy(studyData);

        const planRefs = studyData.protocol ?? [];
        const planFetches = await Promise.all(
          planRefs.map(async ref => {
            const planId = extractIdFromReference(ref.reference);
            if (!planId) return null;
            try {
              return await fetchFhirResource<PlanDefinition>(
                `/fhir/PlanDefinition/${planId}`
              );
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

  const currentPage = parseFormPage(searchParams.get('page'));
  const subtitle = tHeader('subtitle_step', {
    current: FORM_PAGES.indexOf(currentPage) + 1,
    total: FORM_PAGES.length
  });
  const parents = [
    { label: homeTitle, href: '/' },
    { label: study?.title, href: `/research/manage?id=${studyId}` }
  ];

  if (fetchError) {
    return (
      <PageLayout variant='wide'>
        <AppBar subtitle={subtitle} parents={parents} />
        <ContentWraper className='pt-4'>
          <PageHeading className='px-4'>
            {tHeader('title_edit_study')}
          </PageHeading>
          <div className='px-4'>
            <p className='text-foreground text-sm'>{t('result_not_found')}</p>
          </div>
        </ContentWraper>
      </PageLayout>
    );
  }

  if (isFetching || rolesLoading || !study) {
    return (
      <PageLayout variant='wide'>
        <AppBar subtitle={subtitle} parents={parents} />
        <ContentWraper className='pt-4'>
          <PageHeading className='px-4'>
            {tHeader('title_edit_study')}
          </PageHeading>
          <div className='px-4'>
            <p className='text-muted-foreground text-sm'>{t('loading')}</p>
          </div>
        </ContentWraper>
      </PageLayout>
    );
  }

  const roleIds = researcherRoles.map(researcherRole => researcherRole.id);
  if (!isStudyPrincipalInvestigator(study, roleIds, fhirId)) {
    return (
      <PageLayout variant='wide'>
        <AppBar subtitle={subtitle} parents={parents} />
        <ContentWraper className='pt-4'>
          <PageHeading className='px-4'>
            {tHeader('title_edit_study')}
          </PageHeading>
          <div className='px-4' data-testid='not-principal-investigator'>
            <p className='text-foreground text-sm'>
              {tResearch('edit.not_principal_investigator')}
            </p>
          </div>
        </ContentWraper>
      </PageLayout>
    );
  }

  return (
    <PageLayout variant='wide'>
      <AppBar subtitle={subtitle} parents={parents} />
      <ContentWraper className='pt-4'>
        <PageHeading className='px-4'>
          {tHeader('title_edit_study')}
        </PageHeading>
        <div className='px-4'>
          <EditResearchForm study={study} planDefinitions={planDefinitions} />
        </div>
      </ContentWraper>
    </PageLayout>
  );
}
