'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import EmptyState from '@/components/general/empty-state';
import PageLayout from '@/components/page-layout';
import { ResearchQuote } from '@/components/research-quote';
import { InputWithIcon } from '@/components/ui/input-with-icon';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { lazyComponent } from '@/lib/lazy-component';
import {
  useCuratedAssessments,
  useFeaturedAssessments
} from '@/services/api/assessment';
import { useResearchProgress } from '@/services/api/research';
import { getQuestionnaireCategoryCode } from '@/utils/fhir/questionnaire-category';
import type { Questionnaire } from 'fhir/r4';
import { SearchIcon, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import AssessmentCard from './assessment-card';
import { deriveResearchNavigation } from './assessment-drawer';
import AssessmentsFilter, { type Filters } from './assessments-filter';
import FeaturedRail from './featured-rail';

const AssessmentDrawerContent = lazyComponent(
  () => import('./assessment-drawer'),
  { ssr: false }
);

/**
 * Resolve a `{n}` count template from the catalog. Next-intl interpolates it
 * in production; the fallback keeps an unresolved template readable.
 *
 * @param template - Message text that may contain a `{n}` placeholder.
 * @param count - Count to render inside the parentheses.
 * @returns The message with the count applied.
 */
function withCount(template: string, count: number): string {
  return template.replace('{n}', String(count));
}

/**
 * Label for the active-search badge.
 *
 * Next-intl interpolates the `{term}` placeholder; when a translator returns
 * the key itself or leaves the placeholder unresolved, fall back to the plain
 * label so the badge always shows the active term.
 *
 * @param label - Message resolved for the `search_badge` key.
 * @param term - Active search term.
 * @returns The badge label with the search term applied.
 */
function resolveSearchBadge(label: string, term: string): string {
  const unresolved = label === 'search_badge' || label.includes('{term}');
  return unresolved ? `Search: ${term}` : label;
}

/** Filter the curated list by search term and selected categories. */
function filterAssessments(
  assessments: Questionnaire[],
  searchTerm: string,
  filters: Filters
): Questionnaire[] {
  let result = assessments;

  // Text search on title + description
  if (searchTerm) {
    const query = searchTerm.toLowerCase();
    result = result.filter(
      a =>
        a.title?.toLowerCase().includes(query) ||
        a.description?.toLowerCase().includes(query)
    );
  }

  // Category filter
  if (filters.categories.length > 0) {
    result = result.filter(a => {
      const code = getQuestionnaireCategoryCode(a.useContext);
      return code != null && filters.categories.includes(code);
    });
  }

  return result;
}

/** Grid content with loading, empty, and result states. */
function InstrumentsGrid({
  isLoading,
  instruments,
  searchTerm,
  onAssessmentClick,
  t,
  tCommon
}: Readonly<{
  isLoading: boolean;
  instruments: Questionnaire[];
  searchTerm: string;
  onAssessmentClick: (q: Questionnaire) => void;
  t: (key: string, params?: Record<string, string>) => string;
  tCommon: (key: string) => string;
}>) {
  if (isLoading) {
    return (
      <div className='text-muted-foreground flex items-center justify-center py-16 text-sm'>
        {tCommon('loading')}
      </div>
    );
  }

  if (instruments.length === 0) {
    const subtitle = searchTerm
      ? t('try_different')
      : t('no_instruments_filter');
    return (
      <EmptyState
        className='py-16'
        title={t('no_instruments')}
        subtitle={subtitle}
      />
    );
  }

  return (
    <div className='grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'>
      {instruments.map(q => (
        <AssessmentCard
          key={q.id}
          questionnaire={q}
          variant='compact'
          onClick={() => onAssessmentClick(q)}
        />
      ))}
    </div>
  );
}

/** Full assessments hub page. */
export default function AssessmentsList() {
  const t = useTranslations('assessment');
  const tHeader = useTranslations('page-header');
  const tCommon = useTranslations('common');
  const title = useNavTitle('/assessments', 'assessment_center');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const baseUrl = globalThis.window?.location.origin ?? '';
  const isDrawerOpenParam = searchParams.get('isDrawerOpen') === 'true';
  const assessmentIdParam = searchParams.get('assessmentId');

  const { state: authState } = useAuth();
  const [isPending, startTransition] = useTransition();
  const { data: curated = [], isLoading: curatedLoading } =
    useCuratedAssessments();
  const { data: featured = [], isLoading: featuredLoading } =
    useFeaturedAssessments();
  const { data: researchProgress } = useResearchProgress();
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<Filters>({
    categories: [],
    sort: 'a-z'
  });

  const [selectedAssessment, setSelectedAssessment] =
    useState<Questionnaire | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [currentLocation, setCurrentLocation] = useState('');

  const isPractitioner = authState?.userInfo?.role_name === 'practitioner';

  const { researchUrl, researchComplete } = deriveResearchNavigation(
    selectedAssessment,
    researchProgress
  );

  const filtered = useMemo(
    () => filterAssessments(curated, searchTerm, filters),
    [curated, searchTerm, filters]
  );

  /** Find a questionnaire by ID from the curated list. */
  const findAssessmentById = (id: string) =>
    curated.find(q => q.id === id) ?? null;

  // Restore drawer state from URL on mount
  useEffect(() => {
    if (isDrawerOpenParam && assessmentIdParam) {
      const found = findAssessmentById(assessmentIdParam);
      if (found) {
        setSelectedAssessment(found);
        setIsOpen(true);
        setCurrentLocation(`${baseUrl}${pathname}?${searchParams.toString()}`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Open drawer for an assessment. */
  const handleAssessmentClick = (assessment: Questionnaire) => {
    if (!assessment?.id) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('isDrawerOpen', 'true');
    params.set('assessmentId', assessment.id);
    router.push(`?${params.toString()}`, { scroll: false });
    setSelectedAssessment(assessment);
    setIsOpen(true);
    setCurrentLocation(`${baseUrl}${pathname}?${params.toString()}`);
  };

  /** Close drawer. */
  const handleDrawerClose = () => {
    setIsOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('isDrawerOpen');
    params.delete('assessmentId');
    router.push(`?${params.toString()}`, { scroll: false });
  };

  /** Removes a category code from the active filters. */
  const handleRemoveCategory = (cat: string) => {
    setFilters(prev => ({
      ...prev,
      categories: prev.categories.filter(c => c !== cat)
    }));
  };

  const hasActiveFilters =
    filters.categories.length > 0 || searchTerm.length > 0;

  /** Badge label for the active search term. */
  const searchBadge = resolveSearchBadge(
    t('search_badge', { term: searchTerm }),
    searchTerm
  );

  const isLoading = curatedLoading || featuredLoading;

  return (
    <PageLayout variant='wide'>
      <AppBar
        subtitle={tHeader('subtitle_assessments', { count: filtered.length })}
      />

      <ContentWraper className='pt-4'>
        <PageHeading className='px-4'>{title}</PageHeading>
        <ResearchQuote className='px-4' />

        {/* Search + Filter */}
        <div className='flex items-center gap-2 px-4'>
          <InputWithIcon
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder={t('search')}
            className='bg-muted h-[50px] w-full border-0'
            startIcon={
              <SearchIcon className='text-turquoise-deep' width={16} />
            }
          />
          <AssessmentsFilter onChange={setFilters} />
        </div>

        {/* Active filter badges */}
        {hasActiveFilters && (
          <div className='flex flex-wrap items-center gap-2 px-4 pt-2'>
            {filters.categories.map(cat => (
              <span
                key={cat}
                className='bg-accent text-accent-foreground ring-turquoise-deep flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ring-1'
              >
                {cat}
                <button
                  type='button'
                  onClick={() => handleRemoveCategory(cat)}
                  className='ml-1 cursor-pointer'
                  aria-label={t('remove_filter', { category: cat })}
                >
                  <X size={12} />
                </button>
              </span>
            ))}

            {searchTerm && (
              <span className='bg-accent text-accent-foreground ring-turquoise-deep flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ring-1'>
                {searchBadge}
                <button
                  type='button'
                  onClick={() => setSearchTerm('')}
                  className='ml-1 cursor-pointer'
                  aria-label={t('clear_search')}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            <button
              type='button'
              onClick={() => {
                setSearchTerm('');
                setFilters({ categories: [], sort: 'a-z' });
              }}
              className='text-muted-foreground text-xs underline'
            >
              {t('clear_all')}
            </button>
          </div>
        )}

        {/* Featured Rail */}
        {!searchTerm && filters.categories.length === 0 && (
          <FeaturedRail
            questionnaires={featured}
            onAssessmentClick={handleAssessmentClick}
          />
        )}

        {/* Instruments Grid */}
        <div className='px-4 pt-4'>
          <h2 className='text-charcoal-700 text-card-title-sm mb-2'>
            {searchTerm || filters.categories.length > 0
              ? withCount(
                  t('results_n', { n: filtered.length }),
                  filtered.length
                )
              : withCount(
                  t('all_instruments_n', { n: curated.length }),
                  curated.length
                )}
          </h2>

          <InstrumentsGrid
            isLoading={isLoading}
            instruments={filtered}
            searchTerm={searchTerm}
            onAssessmentClick={handleAssessmentClick}
            t={t}
            tCommon={tCommon}
          />
        </div>
      </ContentWraper>

      <AssessmentDrawerContent
        open={isOpen}
        onClose={handleDrawerClose}
        selectedAssessment={selectedAssessment}
        researchUrl={researchUrl}
        researchComplete={researchComplete}
        currentLocation={currentLocation}
        isPending={isPending}
        isPractitioner={isPractitioner}
        startTransition={startTransition}
        router={router}
      />
    </PageLayout>
  );
}
