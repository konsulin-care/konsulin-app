/* eslint-disable sonarjs/cognitive-complexity, max-lines, complexity, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call */
import PageLoader from '@/components/general/page-loader';
import { SmartFormShell } from '@/components/general/smart-form-shell';
import ShareResearchButton from '@/components/research/share-research-button';
import type { DrawerCopy } from '@/constants/research-copy';
import { MID_BATCH_MESSAGES } from '@/constants/research-copy';
import { Roles } from '@/constants/roles';
import { useFab } from '@/context/fabContext';
import { useAutoAdvance } from '@/hooks/useAutoAdvance';
import { useDraftAutoSave } from '@/hooks/useDraftAutoSave';
import { useRequiredValidation } from '@/hooks/useRequiredValidation';
import { useTranslations } from '@/i18n';
import { useSubmitQuestionnaire } from '@/services/api/assessment';
import { useResearchProgress } from '@/services/api/research';
import { nextAssessmentInStudy } from '@/utils/fhir/research';
import {
  buildResearchTags,
  withResearchTags
} from '@/utils/fhir/research-tags';
import { readRecruitmentOrg } from '@/utils/research-recruitment';
import { BookCheck } from 'lucide-react';
import Image from 'next/image';

import { AssessmentThemeProvider } from '@/components/general/assessment-theme-provider';
import { CardStackContainer } from '@/components/general/card-stack-container';
import OfflineQueuedNotice from '@/components/general/offline-queued-notice';
import AppDrawer from '@/components/ui/app-drawer';
import CircularProgress from '@/components/ui/circular-progress';
import { dbGet, dbSet, STORES } from '@/lib/indexeddb';
import type { RendererConfig } from '@aehrc/smart-forms-renderer';
import { getResponse, useBuildForm } from '@aehrc/smart-forms-renderer';
import { Questionnaire, QuestionnaireResponse } from 'fhir/r4';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ReactNode
} from 'react';
import { toast } from 'react-toastify';

import { buildRendererStrings } from '@/components/general/renderer-strings';
import { useRuntimeConfig } from '@/components/general/runtime-config-provider';

/**
 * True when a submission result is the offline queue marker rather than a
 * persisted QuestionnaireResponse.
 *
 * @param result - Value returned by the submit mutation.
 * @returns Whether the response was queued for offline replay.
 */
function isOfflineQueuedResult(result: unknown): boolean {
  return (
    typeof result === 'object' &&
    result !== null &&
    (result as { queued?: unknown }).queued === true
  );
}

interface FhirFormsRendererProps {
  questionnaire: Questionnaire;
  isAuthenticated: boolean;
  patientId?: string;
  formType?: string;
  role?: string;
  practitionerId?: string;
  ownerId?: string; // for scoping IndexedDB drafts per user/guest
}

/**
 *
 */
function FhirFormsRenderer(props: FhirFormsRendererProps) {
  const t = useTranslations('toast');
  const rd = useTranslations('research');
  const qd = useTranslations('common');
  const {
    questionnaire,
    isAuthenticated,
    patientId,
    formType,
    role,
    practitionerId
  } = props;

  const [isPending, startTransition] = useTransition();
  const [response, setResponse] = useState<QuestionnaireResponse | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const studyId = searchParams.get('study');
  const isResearchFlow = Boolean(studyId);
  const doneIds = useMemo(
    () => (searchParams.get('done') ?? '').split(',').filter(Boolean),
    [searchParams]
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isQueued, setIsQueued] = useState(false);
  const { dispatch } = useFab();
  const draftOwnerId = props.ownerId || practitionerId || patientId || '';
  const { terminologyServer } = useRuntimeConfig();

  const rendererConfigOptions: RendererConfig = useMemo(
    () => ({
      itemResponsive: {
        labelBreakpoints: { xs: 12, md: 12 },
        fieldBreakpoints: { xs: 12, md: 12 },
        columnGapPixels: 24,
        rowGapPixels: 4
      },
      rendererStrings: buildRendererStrings(key => qd(key)),
      // The assessment page already prints the questionnaire title as its h1.
      hideQuestionnaireTitle: true
    }),
    [qd]
  );

  const isBuilding = useBuildForm({
    questionnaire,
    questionnaireResponse: response,
    rendererConfigOptions,
    // Terminology server URL from runtime config.
    // Empty string when TX_URL is not set — disables terminology lookups.
    terminologyServerUrl: terminologyServer
  });

  const { mutateAsync: submitQuestionnaire } = useSubmitQuestionnaire(
    questionnaire.id,
    isAuthenticated,
    questionnaire.title,
    draftOwnerId
  );

  const { data: researchProgress } = useResearchProgress();

  /** Next questionnaire after submitting this one: the current batch of the
   * study the chain came from, or the shortest current batch that deploys it
   * when no study is in play. Null when it is not part of any research batch. */
  const continuation = useMemo(
    () =>
      nextAssessmentInStudy(
        researchProgress?.studies ?? [],
        questionnaire.id,
        isResearchFlow ? (studyId ?? undefined) : undefined,
        isResearchFlow ? doneIds : []
      ),
    [researchProgress, questionnaire.id, isResearchFlow, studyId, doneIds]
  );

  /** True when the batch has another questionnaire after the current one. */
  const hasNextQuestionnaire =
    isResearchFlow && Boolean(continuation?.nextQuestionnaireId);

  /** True when the current questionnaire finishes the current batch. */
  const isBatchComplete =
    isResearchFlow &&
    Boolean(continuation) &&
    !continuation?.nextQuestionnaireId;

  /** Server-side progress for the study the continuation chain belongs to. */
  const continuationStudy = useMemo(
    () =>
      researchProgress?.studies.find(
        item => item.study.id === continuation?.studyId
      ),
    [researchProgress, continuation?.studyId]
  );

  /**
   * Research meta.tag codings for the submitted response. Null for
   * non-research flows and when the continuation batch cannot be resolved.
   * The batch-complete milestone is only added when the server-known
   * completions did not already cover every questionnaire in the batch. The
   * study-joined milestone is added when this response completes the
   * participant's first batch, i.e. history shows no other batch they
   * participated in.
   */
  const researchTags = useMemo(() => {
    const batch = continuationStudy?.currentBatch;
    const resolvedStudyId = continuation?.studyId ?? studyId;
    if (!isResearchFlow || !batch || !resolvedStudyId) return null;
    const serverCompleted = new Set(
      continuationStudy?.completedQuestionnaireIds
    );
    const completesBatch =
      isBatchComplete &&
      batch.questionnaireIds.some(id => !serverCompleted.has(id));
    const joinsStudy =
      completesBatch &&
      !(continuationStudy?.history ?? []).some(
        entry => entry.participated && entry.batchId !== batch.id
      );
    return buildResearchTags({
      studyId: resolvedStudyId,
      batchId: batch.id,
      completesBatch,
      joinsStudy,
      recruitedByOrganizationId:
        typeof window === 'undefined'
          ? undefined
          : (readRecruitmentOrg(window.localStorage, resolvedStudyId) ??
            undefined)
    });
  }, [
    isResearchFlow,
    continuation,
    continuationStudy,
    studyId,
    isBatchComplete
  ]);

  /** Title of the study the completed batch belongs to, for the share invite. */
  const studyTitle =
    researchProgress?.studies.find(
      item => item.study.id === continuation?.studyId
    )?.study.title ?? '';

  /**
   * Progress within the continuation study's current batch: server-known
   * completions, chain-done ids, and the current questionnaire unioned and
   * intersected with the batch ids. Null when the batch cannot be resolved.
   */
  const batchProgress = useMemo(() => {
    const study = researchProgress?.studies.find(
      item => item.study.id === continuation?.studyId
    );
    const batchIds = study?.currentBatch?.questionnaireIds ?? [];
    if (batchIds.length === 0) return null;
    const completedSet = new Set([
      ...(study?.completedQuestionnaireIds ?? []),
      ...doneIds,
      questionnaire.id
    ]);
    const completed = batchIds.filter(id => completedSet.has(id)).length;
    return { completed, total: batchIds.length };
  }, [researchProgress, continuation?.studyId, doneIds, questionnaire.id]);

  /**
   * Zero-based variation index for the mid-batch drawer copy, seeded by the
   * questionnaire id so each questionnaire shows a fresh variation while
   * staying stable across re-renders. The English pool in research-copy.ts
   * remains the selection data; rendered copy resolves through research.json.
   */
  const midBatchVariation = useMemo(() => {
    let seed = 0;
    for (const ch of questionnaire.id) {
      seed = (seed * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
    }
    return seed % MID_BATCH_MESSAGES.length;
  }, [questionnaire.id]);

  /** Title/body for the submission drawer, keyed on the flow state. */
  const drawerCopy: DrawerCopy = (() => {
    if (hasNextQuestionnaire) {
      if (batchProgress === null) {
        return {
          title: rd('mid_batch_fallback.title'),
          body: rd('mid_batch_fallback.body')
        };
      }
      if (batchProgress.total - batchProgress.completed === 1) {
        return { title: rd('almost_there'), body: rd('almost_there_body') };
      }
      const variation = midBatchVariation + 1;
      return {
        title: rd(`mid_batch_${variation}.title`),
        body: rd(`mid_batch_${variation}.body`, {
          completed: batchProgress.completed,
          total: batchProgress.total
        })
      };
    }
    if (isBatchComplete) {
      return { title: rd('batch_complete'), body: rd('batch_complete_body') };
    }
    return formType === 'research'
      ? {
          title: rd('standalone_research'),
          body: rd('standalone_research_body')
        }
      : { title: rd('standalone'), body: rd('standalone_body') };
  })();

  const { requiredItemEmpty, checkRequiredIsEmpty, invalidItems } =
    useRequiredValidation();

  useEffect(() => {
    dbGet<{ response: QuestionnaireResponse }>(STORES.assessmentDrafts, [
      draftOwnerId,
      questionnaire.id
    ])
      .then(saved => {
        // A saved copy with an id is a submitted response (guest /result and
        // /report use it); only unsubmitted drafts may be restored.
        if (saved?.response && !saved.response.id) {
          setResponse(saved.response);
        }
        return saved;
      })
      .catch((err: unknown) => console.warn('[IndexedDB]', err));
  }, [draftOwnerId, questionnaire.id]);

  const autoSave = useDraftAutoSave(STORES.assessmentDrafts, qr => ({
    ownerId: draftOwnerId,
    questionnaireId: questionnaire.id,
    response: qr,
    updatedAt: Date.now(),
    // Research drafts carry the study and the current batch end so the route
    // cleaner can expire them once the batch is no longer current.
    ...(isResearchFlow
      ? {
          studyId: continuation?.studyId,
          batchEnd: continuationStudy?.currentBatch?.end
        }
      : {})
  }));

  /** Validates required fields before submission. */
  const handleValidation = useCallback(() => {
    if (Object.keys(invalidItems).length === 0) {
      setIsOpen(true);
    } else {
      checkRequiredIsEmpty();
    }
  }, [invalidItems, checkRequiredIsEmpty]);

  /** Navigates after form submission based on button label. */
  const handleNavigate = (buttonLabel: string, responseId?: string) => {
    startTransition(() => {
      if (buttonLabel === 'result' || !continuation?.nextQuestionnaireId) {
        // Final questionnaire of a batch: both roles land on the study report.
        if (isBatchComplete && continuation?.studyId) {
          router.replace(`/report?id=${continuation.studyId}&completed=1`);
        } else if (isAuthenticated) {
          const basePath = patientId
            ? `/record?id=${patientId}&view=QuestionnaireResponse/${responseId}`
            : `/record?view=QuestionnaireResponse/${responseId}`;
          router.replace(basePath);
        } else {
          router.replace(`/result?id=${responseId}`);
        }
        setIsSubmitting(false);
      } else {
        // Close the drawer before navigating so it never carries over to the
        // next questionnaire when the renderer stays mounted.
        setIsOpen(false);
        const nextDone = [...doneIds, questionnaire.id];
        router.push(
          `/assessments?id=${continuation.nextQuestionnaireId}&study=${continuation.studyId}&done=${nextDone.join(',')}`
        );
        setIsSubmitting(false);
      }
    });
  };

  /** Submits the questionnaire response and triggers post-submit actions. */
  const handleSubmitQuestionnaire = async (buttonLabel: string) => {
    setIsSubmitting(true);

    const questionnaireResponse = getResponse();
    if (!questionnaireResponse) return;

    let author;
    let subject;

    if (isAuthenticated) {
      // Authenticated
      if (role === Roles.Practitioner) {
        if (!practitionerId || !patientId) {
          toast.error(t('missing_practitioner'));
          setIsSubmitting(false);
          return;
        }
        author = { reference: `Practitioner/${practitionerId}` };
        subject = { reference: `Patient/${patientId}` };
      } else {
        if (!patientId) {
          toast.error(t('missing_patient'));
          setIsSubmitting(false);
          return;
        }
        author = { reference: `Patient/${patientId}` };
        subject = { reference: `Patient/${patientId}` };
      }
    } else {
      author = undefined;
      subject = undefined;
    }

    try {
      const payload = { ...questionnaireResponse, author, subject };
      const submitResult = await submitQuestionnaire(
        researchTags ? withResearchTags(payload, researchTags) : payload
      );

      if (isOfflineQueuedResult(submitResult)) {
        // The response is saved locally and will replay later. Show the
        // offline confirmation instead of navigating, interpreting, or
        // storing a guest draft with an undefined response id.
        setIsQueued(true);
        setIsSubmitting(false);
        setIsOpen(false);
        return;
      }

      /* save questionnaire response to IndexedDB for guest */
      if (!isAuthenticated) {
        dbSet(STORES.assessmentDrafts, {
          ownerId: draftOwnerId,
          questionnaireId: questionnaire.id,
          response: { ...questionnaireResponse, id: submitResult.id },
          updatedAt: Date.now()
        }).catch((err: unknown) => console.warn('[IndexedDB]', err));
      }

      handleNavigate(buttonLabel, submitResult.id);
    } catch (error) {
      console.error('Error message :', error);
      toast.error(t('submit_error'));
      setIsSubmitting(false);
    }
  };

  const canAutoAdvance =
    hasInteracted &&
    requiredItemEmpty === 0 &&
    !isBuilding &&
    !(isAuthenticated && !patientId);

  const isSelfAutoSubmit =
    !isResearchFlow && (role === Roles.Patient || !isAuthenticated);

  useAutoAdvance({
    ready: canAutoAdvance,
    resetKey: questionnaire.id,
    onAdvance: () => {
      if (isSelfAutoSubmit) {
        if (!isSubmitting) {
          handleSubmitQuestionnaire('result').catch(console.error);
        }
        return;
      }
      setIsOpen(true);
    }
  });

  const drawerTitleText = (
    <div className='text-card-title mb-2'>{drawerCopy.title}</div>
  );

  const drawerDescriptionText = (
    <span className='text-sm opacity-50'>{drawerCopy.body}</span>
  );

  const ctaLabel =
    isResearchFlow && continuation?.nextQuestionnaireId
      ? qd('questionnaire_drawer.continue')
      : qd('questionnaire_drawer.see_results');

  /** Submits and navigates to the next questionnaire, or the result page.
   * The destination mirrors the CTA label: only research flows continue. */
  const handlePrimaryAction = () => {
    const destination =
      isResearchFlow && continuation?.nextQuestionnaireId
        ? 'continue'
        : 'result';
    handleSubmitQuestionnaire(destination).catch(console.error);
  };

  let footerContent: ReactNode = null;
  if (hasNextQuestionnaire) {
    footerContent = (
      <button
        type='button'
        className='text-muted-foreground mt-2 w-full text-center text-sm underline underline-offset-4'
        onClick={() => {
          handleSubmitQuestionnaire('result').catch(console.error);
        }}
      >
        {qd('questionnaire_drawer.see_results')}
      </button>
    );
  } else if (isBatchComplete) {
    footerContent = (
      <ShareResearchButton
        title={studyTitle}
        isPatient={isAuthenticated && Boolean(patientId)}
        fhirId={patientId}
        studyId={continuation?.studyId}
        className='text-muted-foreground mt-2 w-full text-center text-sm underline underline-offset-4'
      />
    );
  }

  // Sync FAB action state when user has interacted with the form
  useEffect(() => {
    if (hasInteracted) {
      dispatch({
        type: 'SET_ACTION',
        config: {
          label: qd('questionnaire_drawer.submit'),
          icon: BookCheck,
          onAction: handleValidation,
          isSaving: isSubmitting,
          disabled:
            requiredItemEmpty > 0 ||
            (role === Roles.Practitioner && !patientId),
          variant: 'primary'
        }
      });
    } else {
      dispatch({ type: 'SET_ACTION', config: null });
    }
  }, [
    hasInteracted,
    requiredItemEmpty,
    role,
    patientId,
    isSubmitting,
    handleValidation,
    dispatch,
    qd
  ]);

  // Clean up action state on unmount
  useEffect(() => {
    return () => dispatch({ type: 'SET_ACTION', config: null });
  }, [dispatch]);

  if (isBuilding) {
    return <PageLoader />;
  }

  if (isQueued) {
    return <OfflineQueuedNotice />;
  }

  return (
    <AssessmentThemeProvider>
      <CardStackContainer>
        <SmartFormShell
          className='custom-smart-form'
          onChange={() => {
            autoSave();
            if (!hasInteracted) setHasInteracted(true);
          }}
        />
      </CardStackContainer>

      <AppDrawer
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={drawerTitleText}
        description={hasNextQuestionnaire ? undefined : drawerDescriptionText}
        ctaLabel={ctaLabel}
        onCtaClick={handlePrimaryAction}
        ctaLoading={isSubmitting || isPending}
        footerContent={footerContent}
      >
        {hasNextQuestionnaire && batchProgress && (
          <div className='flex flex-col items-center gap-4'>
            <CircularProgress
              value={batchProgress.completed / batchProgress.total}
              size={120}
              className='text-primary'
            />
            <p className='text-center text-sm opacity-50'>{drawerCopy.body}</p>
          </div>
        )}
        {!hasNextQuestionnaire && (
          <div className='flex flex-col items-center gap-4'>
            <Image
              className='rounded-[8px] object-cover'
              src='/images/submit-questionnaire.png'
              height={0}
              width={200}
              style={{ width: '200', height: 'auto' }}
              alt={qd('questionnaire_drawer.success_alt')}
            />
          </div>
        )}
      </AppDrawer>
    </AssessmentThemeProvider>
  );
}
export default FhirFormsRenderer;
