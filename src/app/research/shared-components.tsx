import QuestionnaireUploadDrawer from '@/components/shared/questionnaire-upload-drawer';
import type { Questionnaire } from 'fhir/r4';
import type { ReadonlyURLSearchParams, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useCallback, useMemo } from 'react';
import type {
  FieldArrayWithId,
  FieldErrors,
  UseFieldArrayReturn,
  UseFormReturn
} from 'react-hook-form';
import { buildEditUrl } from './edit/build-edit-url';
import type { FormData as EditFormData } from './edit/form-defaults';
import type { FormPage } from './form-pages';
import { Step1, Step2, Step3 } from './register/research-form-steps';
import ReviewStep from './review-step';
import type { QuestionnaireOption } from './shared';
import StepIndicator from './step-indicator';
import { pagesWithErrors } from './step-validation';
import StudyFormPreview, {
  type StudyFormPreviewProps
} from './study-form-preview';

/** Renders option name with optional metadata line (duration, category). */
export function renderOptionWithMetadata(option: {
  name: string;
  duration?: number | null;
  category?: string | null;
}): ReactNode {
  const hasMetadata = option.duration != null || option.category != null;
  return (
    <div className='flex flex-col'>
      <span>{option.name}</span>
      {hasMetadata && (
        <span className='text-muted-foreground text-xs'>
          {[
            option.duration == null ? null : `${option.duration} min`,
            option.category
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      )}
    </div>
  );
}

interface BatchFormData {
  title: string;
  description?: string;
  batches: { startDate: string; endDate: string; questionnaireIds: string[] }[];
}

/** Inputs of the edit form's advance and submit actions. */
export interface EditFormActionsOptions {
  page: FormPage;
  /**
   * @deprecated Title values no longer gate the advance action; kept so
   * existing callers keep compiling until they drop the prop.
   */
  values?: {
    title: string | undefined;
    description: string | undefined;
    target: number | undefined;
    question: string | undefined;
    ethicsStatus: string | undefined;
  };
  /**
   * @deprecated The advance action is never disabled; kept so existing callers
   * keep compiling until they drop the prop.
   */
  selectedCount?: number;
  trigger: UseFormReturn<EditFormData>['trigger'];
  router: ReturnType<typeof useRouter>;
  searchParams: ReadonlyURLSearchParams;
  handleSubmit: UseFormReturn<EditFormData>['handleSubmit'];
  onSubmitForm: (data: EditFormData) => void | Promise<void>;
}

/**
 * Build the edit form's advance and submit actions.
 * @param options - current page and form callbacks
 * @returns the memoized form actions
 */
export function useEditFormActions(options: EditFormActionsOptions): {
  onAdvance: () => void;
  onSubmit: () => void;
} {
  const { page, trigger, router, searchParams } = options;
  const { handleSubmit, onSubmitForm } = options;

  const onAdvance = useCallback(() => {
    if (page === 'title') {
      void trigger(['title', 'description'])
        .then(valid => {
          if (valid) router.push(buildEditUrl(searchParams, 'questionnaire'));
          return valid;
        })
        .catch(() => {});
      return;
    }
    if (page === 'questionnaire') {
      router.push(buildEditUrl(searchParams, 'batch'));
      return;
    }
    if (page === 'batch') {
      router.push(buildEditUrl(searchParams, 'review'));
    }
  }, [page, trigger, router, searchParams]);

  const onSubmit = useCallback(() => {
    void handleSubmit(onSubmitForm)();
  }, [handleSubmit, onSubmitForm]);

  return useMemo(() => ({ onAdvance, onSubmit }), [onAdvance, onSubmit]);
}

/** Props of the study preview pane shown on the review page. */
export interface StudyPreviewPaneProps {
  control?: StudyFormPreviewProps['control'];
  organizationName?: string;
  leadName?: string;
  durations?: StudyFormPreviewProps['durations'];
  questionnaireOptions?: StudyFormPreviewProps['questionnaireOptions'];
}

/**
 * Render the participant preview from the live form values.
 * @param props - live form control, names, durations and questionnaire options
 * @returns the participant-facing study preview
 */
export function StudyPreviewPane(
  props: Readonly<StudyPreviewPaneProps>
): ReactNode {
  return (
    <StudyFormPreview
      control={props.control}
      organizationName={props.organizationName}
      leadName={props.leadName}
      durations={props.durations}
      questionnaireOptions={props.questionnaireOptions}
    />
  );
}

/** Props of the edit form's step renderer with its review preview values. */
export interface EditStepsProps {
  effectivePage: FormPage;
  title: string;
  studyTitle: string;
  onNavigate: (page: FormPage) => void;
  previewValues: StudyPreviewPaneProps;
  // @type react-hook-form pass-through: Step1/Step2/Step3 enforce per-step types
  register: UseFormReturn<BatchFormData>['register'];
  errors: FieldErrors<BatchFormData>;
  libraryOptions: QuestionnaireOption[];
  availableQuestionnaires: QuestionnaireOption[];
  selectedIds: string[];
  handleSelectLibrary: (ids: string[]) => void;
  handleOpenUploadDrawer: () => void;
  fields: FieldArrayWithId<BatchFormData, 'batches'>[];
  batches: BatchFormData['batches'];
  setValue: UseFormReturn<BatchFormData>['setValue'];
  append: UseFieldArrayReturn<BatchFormData, 'batches'>['append'];
  remove: UseFieldArrayReturn<BatchFormData, 'batches'>['remove'];
  lockedBatchIndices?: number[];
}

/** Inputs of the shared questionnaire upload drawer. */
export interface StudyUploadDrawerProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (questionnaire: Questionnaire) => void;
  resolvePublisher: () => string;
}

/**
 * Render the questionnaire upload drawer with the researcher form settings.
 * @param props - open state, close/upload handlers and publisher resolver
 * @returns the questionnaire upload drawer
 */
export function StudyUploadDrawer(
  props: Readonly<StudyUploadDrawerProps>
): ReactNode {
  return (
    <QuestionnaireUploadDrawer
      open={props.open}
      onClose={props.onClose}
      onUploaded={props.onUploaded}
      showFee={false}
      showImage={false}
      context='research'
      resolvePublisher={props.resolvePublisher}
    />
  );
}

/**
 * Render the edit wizard steps, including the review preview from draft values.
 * @param props - current page, step data and preview values
 * @returns the active step, or the review step with its preview
 */
export function EditSteps(props: Readonly<EditStepsProps>): ReactNode {
  const { previewValues, ...rest } = props;
  return RenderStep({
    ...rest,
    preview: <StudyPreviewPane {...previewValues} />
  });
}

/** Shared step renderer for register and edit research forms. */
export function RenderStep(
  props: Readonly<{
    effectivePage: FormPage;
    title: string;
    studyTitle: string;
    onNavigate: (page: FormPage) => void;
    preview: ReactNode;
    // @type react-hook-form pass-through: Step1/Step2/Step3 enforce per-step types
    register: UseFormReturn<BatchFormData>['register'];
    errors: FieldErrors<BatchFormData>;
    libraryOptions: QuestionnaireOption[];
    availableQuestionnaires: QuestionnaireOption[];
    selectedIds: string[];
    handleSelectLibrary: (ids: string[]) => void;
    handleOpenUploadDrawer: () => void;
    fields: FieldArrayWithId<BatchFormData, 'batches'>[];
    batches: BatchFormData['batches'];
    setValue: UseFormReturn<BatchFormData>['setValue'];
    append: UseFieldArrayReturn<BatchFormData, 'batches'>['append'];
    remove: UseFieldArrayReturn<BatchFormData, 'batches'>['remove'];
    lockedBatchIndices?: number[];
  }>
) {
  const {
    effectivePage,
    title,
    studyTitle,
    onNavigate,
    preview,
    register,
    errors,
    libraryOptions,
    availableQuestionnaires,
    selectedIds,
    handleSelectLibrary,
    handleOpenUploadDrawer,
    fields,
    batches,
    setValue,
    append,
    remove,
    lockedBatchIndices = []
  } = props;

  return (
    <div className='space-y-4'>
      <StepIndicator
        page={effectivePage}
        errorPages={pagesWithErrors(errors)}
      />
      <h1 className='text-lg font-bold'>{title}</h1>
      {effectivePage === 'title' && (
        <Step1 register={register} errors={errors} />
      )}
      {effectivePage === 'questionnaire' && (
        <Step2
          libraryOptions={libraryOptions}
          selectedIds={selectedIds}
          onSelect={handleSelectLibrary}
          onOpenUploadDrawer={handleOpenUploadDrawer}
        />
      )}
      {effectivePage === 'batch' && (
        <Step3
          fields={fields}
          errors={errors}
          batches={batches}
          setValue={setValue}
          onAddBatch={() => {
            append({ startDate: '', endDate: '', questionnaireIds: [] });
          }}
          onRemoveBatch={remove}
          lockedBatchIndices={lockedBatchIndices}
          availableQuestionnaires={availableQuestionnaires}
          selectedQuestionnaireIds={selectedIds}
        />
      )}
      {effectivePage === 'review' && (
        <ReviewStep
          title={studyTitle}
          questionnaireCount={selectedIds.length}
          batchCount={fields.length}
          onNavigate={onNavigate}
          preview={preview}
        />
      )}
    </div>
  );
}
