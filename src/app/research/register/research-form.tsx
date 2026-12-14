'use client';

import QuestionnaireUploadDrawer from '@/components/shared/questionnaire-upload-drawer';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { getAPI } from '@/services/api';
import { useOrganizationName } from '@/services/api/organization';
import { useResearcherRoles } from '@/services/api/researcher-roles';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import type { Questionnaire } from 'fhir/r4';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  useFieldArray,
  useForm,
  type Control,
  type Resolver
} from 'react-hook-form';
import { toast } from 'react-toastify';
import { z } from 'zod';
import type { FormPage } from '../form-pages';
import {
  applyPoolChange,
  poolFromBatches,
  uniqueIds
} from '../questionnaire-pool';
import { ResearchFormActionsProvider } from '../research-form-actions-context';
import { ResearchFormFabBridge } from '../research-form-fab-bridge';
import {
  fetchLibraryQuestionnaires,
  libraryOptionsFromQuery,
  type QuestionnaireOption
} from '../shared';
import { RenderStep } from '../shared-components';
import StudyFormPreview, {
  type StudyFormPreviewValues
} from '../study-form-preview';
import { studyMetadataShape } from '../study-metadata-schema';
import { studyPartiesShape } from '../study-parties-schema';
import {
  buildPreviewFacts,
  EMPTY_FORM,
  loadFromStorage,
  readAuthDefaults,
  useDraftPersistence,
  usePageGuards,
  usePartiesDefaults,
  useRegisterFormActions
} from './register-form-state';
import { TitleStepMetadataProvider } from './research-form-steps';
import { submitStudy } from './submit-study';

/** Study fields shared with the edit form. */
const baseSchema = z.object({
  title: z.string().min(1, 'title_required'),
  description: z.string().optional(),
  targetParticipants: z
    .number({ message: 'target_required' })
    .int('target_required')
    .positive('target_required')
    .optional()
    .refine(v => v !== undefined, 'target_required'),
  batches: z
    .array(
      z.object({
        startDate: z.string().min(1, 'start_date_required'),
        endDate: z.string().min(1, 'end_date_required'),
        questionnaireIds: z.array(z.string()).min(1, 'questionnaire_required')
      })
    )
    .min(1, 'batch_required')
});

/**
 * Register schema: the shared study fields plus the metadata and parties steps.
 * Party keys stay optional in the exported schema so the shared edit form
 * keeps typechecking until it adopts the new step; the register resolver uses
 * the strict schema where those keys are required.
 */
export const schema = baseSchema
  .extend(studyMetadataShape.partial().shape)
  .extend(studyPartiesShape.partial().shape);

const registerSchema = baseSchema
  .extend(studyMetadataShape.shape)
  .extend(studyPartiesShape.shape);

/** Form values of the register form. */
export type FormData = z.infer<typeof schema>;

/**
 * Register a new research study.
 * @returns the multi-step register form
 */
export default function ResearchForm() {
  const tToast = useTranslations('toast');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state: authState } = useAuth();
  const authDefaults = readAuthDefaults(authState);
  const { data: researcherRoles = [] } = useResearcherRoles(
    authDefaults.userId
  );
  const { data: organizationName = '' } = useOrganizationName(
    authDefaults.organizationId
  );
  const storedData = useRef(loadFromStorage(authDefaults.storageKey));
  const [customQuestionnaires, setCustomQuestionnaires] = useState<
    QuestionnaireOption[]
  >([]);
  const [isUploadDrawerOpen, setIsUploadDrawerOpen] = useState(false);

  const form = useForm<FormData>({
    // @type the strict schema validates metadata keys that FormData keeps optional
    resolver: zodResolver(registerSchema) as unknown as Resolver<FormData>,
    defaultValues: { ...EMPTY_FORM, ...storedData.current }
  });

  const {
    register,
    control,
    watch,
    setValue,
    getValues,
    trigger,
    handleSubmit,
    formState: { errors }
  } = form;
  // eslint-disable-next-line react-hooks/incompatible-library
  const formValues = watch();
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'batches'
  });

  usePartiesDefaults(researcherRoles, authDefaults.contactEmail, {
    setValue,
    getValues
  });

  const { page, effectivePage } = usePageGuards(
    searchParams.get('page'),
    formValues.title,
    router
  );
  useDraftPersistence(authDefaults.storageKey, formValues, page);

  const { data: libraryQs = [] } = useQuery({
    queryKey: ['questionnaire-library'],
    queryFn: fetchLibraryQuestionnaires
  });

  const preview = useMemo(() => {
    const library = libraryOptionsFromQuery(libraryQs);
    const all = [...library, ...customQuestionnaires];
    return {
      library,
      all,
      durations: Object.fromEntries(
        all.map(o => [o.code, o.duration ?? undefined] as const)
      )
    };
  }, [libraryQs, customQuestionnaires]);

  const previewFacts = buildPreviewFacts(formValues, authDefaults.leadName);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    poolFromBatches(formValues.batches)
  );

  const handleSelectLibrary = useCallback(
    (ids: string[]) => {
      const nextIds = uniqueIds(ids);
      const perBatch = applyPoolChange({
        batches: getValues('batches').map(b => b.questionnaireIds),
        previous: selectedIds,
        next: nextIds,
        lockedIndices: []
      });
      setSelectedIds(nextIds);
      perBatch.forEach((questionnaireIds, index) => {
        setValue(`batches.${index}.questionnaireIds`, questionnaireIds);
      });
    },
    [getValues, selectedIds, setValue]
  );

  const handleUploaded = useCallback(
    (q: Questionnaire) => {
      const code = q.id ?? '';
      const option: QuestionnaireOption = {
        code,
        name: q.title ?? q.id ?? '',
        duration: null,
        category: null
      };
      setCustomQuestionnaires(prev =>
        prev.some(item => item.code === code) ? prev : [...prev, option]
      );
      handleSelectLibrary(uniqueIds([...selectedIds, code]));
    },
    [handleSelectLibrary, selectedIds]
  );

  const onSubmitForm = useCallback(
    async (data: FormData) => {
      try {
        const API = await getAPI();
        await submitStudy(API, {
          data,
          storageKey: authDefaults.storageKey,
          router,
          tToast,
          onPartiesResolved: resolved => {
            setValue('sponsorOrganizationId', resolved.sponsorOrganizationId);
            setValue(
              'collaboratorOrganizationIds',
              resolved.collaboratorOrganizationIds ?? []
            );
            setValue('newOrganizations', []);
          }
        });
      } catch {
        toast.error(tToast('research_create_failed'));
      }
    },
    [authDefaults.storageKey, router, tToast, setValue]
  );

  const handleNavigate = useCallback(
    (target: FormPage) => router.push(`/research/register?page=${target}`),
    [router]
  );

  const formActions = useRegisterFormActions({
    effectivePage,
    title: formValues.title,
    description: formValues.description,
    target: formValues.targetParticipants,
    question: formValues.researchQuestion,
    ethicsStatus: formValues.ethicsStatus,
    selectedCount: selectedIds.length,
    trigger,
    router,
    handleSubmit,
    onSubmitForm
  });

  return (
    <ResearchFormActionsProvider value={formActions}>
      <ResearchFormFabBridge />
      <TitleStepMetadataProvider
        value={{ groupName: organizationName, control, researcherRoles }}
      >
        <div className='space-y-6'>
          {RenderStep({
            effectivePage,
            title: 'Register New Research',
            studyTitle: formValues.title,
            onNavigate: handleNavigate,
            preview: (
              <StudyFormPreview
                // @type the preview reads a superset of the register form values
                control={control as unknown as Control<StudyFormPreviewValues>}
                organizationName={organizationName}
                leadName={previewFacts.lead}
                durations={preview.durations}
                questionnaireOptions={preview.all}
              />
            ),
            register,
            errors,
            libraryOptions: preview.library,
            availableQuestionnaires: preview.all.filter(q =>
              selectedIds.includes(q.code)
            ),
            selectedIds,
            handleSelectLibrary,
            handleOpenUploadDrawer: () => setIsUploadDrawerOpen(true),
            fields,
            batches: formValues.batches,
            setValue,
            append,
            remove
          })}
        </div>
      </TitleStepMetadataProvider>
      <QuestionnaireUploadDrawer
        open={isUploadDrawerOpen}
        onClose={() => setIsUploadDrawerOpen(false)}
        onUploaded={handleUploaded}
        showFee={false}
        showImage={false}
        context='research'
        resolvePublisher={() => authDefaults.leadName ?? 'Researcher'}
      />
    </ResearchFormActionsProvider>
  );
}

export { submitStudy } from './submit-study';
