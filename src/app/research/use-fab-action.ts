'use client';

import type { ActionConfig } from '@/components/fab/types';
import { useFab } from '@/context/fabContext';
import { useTranslations } from '@/i18n';
import type { StudyProgress } from '@/utils/fhir/research';
import { Check, ChevronRight, FlaskConical } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { parseFormPage, type FormPage } from './form-pages';
import {
  useResearchFormActions,
  type ResearchFormActions
} from './research-form-actions-context';

/** Returns form actions if inside a provider, null otherwise. */
function useResearchFormActionsOrNull(): ResearchFormActions | null {
  try {
    return useResearchFormActions();
  } catch {
    return null;
  }
}

/** Inputs for building the FAB action of a researcher form page. */
interface FormPageActionOptions {
  /** Current wizard page. */
  page: FormPage;
  /** Form mode; edit mode always updates the study. */
  mode: 'create' | 'edit';
  /**
   * Legacy advance flag. When a caller still passes `false`, Next renders
   * disabled; omitting it keeps Next enabled.
   */
  canAdvance?: boolean;
  /** Callback that advances to the next page. */
  onAdvance: () => void;
  /** Callback that submits the form. */
  onSubmit: () => void;
  /** Translation lookup for the research namespace. */
  t: (key: string) => string;
}

/**
 * Build the FAB action for a researcher form page.
 *
 * @param options - Page, mode, callbacks and translation lookup
 * @returns The action config for the current page
 */
function formPageAction({
  page,
  mode,
  canAdvance,
  onAdvance,
  onSubmit,
  t
}: FormPageActionOptions): ActionConfig {
  if (mode === 'edit') {
    const secondary =
      page === 'review'
        ? undefined
        : [
            {
              label: t('next_step'),
              icon: ChevronRight,
              onAction: onAdvance
            }
          ];
    return {
      label: t('manage.update_study'),
      icon: Check,
      onAction: onSubmit,
      secondary
    };
  }

  if (page !== 'review') {
    return {
      barLabel: t('next_step'),
      icon: ChevronRight,
      onAction: onAdvance,
      disabled: canAdvance === false
    };
  }

  return {
    label: t('submit'),
    icon: Check,
    onAction: onSubmit
  };
}

/**
 * Sets up the FAB action for research pages.
 *
 * On research form pages (/research/register, /research/edit), the FAB
 * acts as the page CTA (Next/Submit). The advance action stays icon-only and
 * carries its visible label in `barLabel` for the content action bar. On the
 * research list page, only researchers get an action: "Register Survey".
 * Patients and guests get no action from the home page.
 *
 * @param options - Hook configuration
 * @param options.isResearcher - Whether the current user is a researcher
 * @param options.activeStudy - The study the current user can continue
 * @param options.participate - Callback that starts participation in a study
 * @param options.router - Router used to navigate to the form pages
 *
 * @returns Nothing; the FAB action is dispatched into FabContext
 */
export function useResearchFabAction({
  isResearcher,
  router
}: {
  isResearcher: boolean;
  activeStudy: StudyProgress | null;
  participate: (study: StudyProgress) => void;
  router: { push: (url: string) => void };
}) {
  const { dispatch } = useFab();
  const t = useTranslations('research');
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Check if on a research form page
  const isResearchFormPage =
    pathname === '/research/register' || pathname === '/research/edit';

  // Get page from URL params
  const page = parseFormPage(searchParams.get('page'));

  // Get form actions from context (returns null if not inside provider)
  const formActions = useResearchFormActionsOrNull();
  const mode = formActions?.mode ?? 'create';
  const canAdvance = formActions?.canAdvance;
  const onAdvance = formActions?.onAdvance;
  const onSubmit = formActions?.onSubmit;

  // Stable refs so changing callback identities do not re-run the effect
  const routerRef = useRef(router);
  routerRef.current = router;
  // Translation lookups are stable enough not to re-run the effect when the
  // identity of t changes between renders.
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    // Research form pages: use page-level FAB
    if (isResearchFormPage && onAdvance && onSubmit) {
      dispatch({
        type: 'SET_ACTION',
        config: formPageAction({
          page,
          mode,
          canAdvance,
          onAdvance,
          onSubmit,
          t: tRef.current
        })
      });
      return () => dispatch({ type: 'SET_ACTION', config: null });
    }

    // Research list page: show role-based action
    if (isResearcher) {
      dispatch({
        type: 'SET_ACTION',
        config: {
          label: tRef.current('register_survey'),
          icon: FlaskConical,
          onAction: () => {
            routerRef.current.push('/research/register?page=title');
          }
        }
      });
      return () => dispatch({ type: 'SET_ACTION', config: null });
    }

    // Patients and guests get no action from the home page.
    return () => dispatch({ type: 'SET_ACTION', config: null });
  }, [
    dispatch,
    isResearcher,
    isResearchFormPage,
    page,
    mode,
    canAdvance,
    onAdvance,
    onSubmit
  ]);
}
