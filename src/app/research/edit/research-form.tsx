'use client';

import { useAuth } from '@/context/auth/authContext';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useOrganizationName } from '@/services/api/organization';
import { useResearcherRoles } from '@/services/api/researcher-roles';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlanDefinition, Questionnaire, ResearchStudy } from 'fhir/r4';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useFieldArray,
  useForm,
  useWatch,
  type Resolver
} from 'react-hook-form';
import { parseFormPage, type FormPage } from '../form-pages';
import {
  applyPoolChange,
  poolFromBatches,
  uniqueIds
} from '../questionnaire-pool';
import { useRegisterFormActions } from '../register/register-form-state';
import { TitleStepMetadataProvider } from '../register/research-form-steps';
import { ResearchFormActionsProvider } from '../research-form-actions-context';
import { ResearchFormFabBridge } from '../research-form-fab-bridge';
import {
  fetchLibraryQuestionnaires,
  libraryOptionsFromQuery,
  type QuestionnaireOption
} from '../shared';
import {
  EditSteps,
  StudyUploadDrawer,
  type StudyPreviewPaneProps
} from '../shared-components';
import { buildEditUrl } from './build-edit-url';
import {
  computeLockedBatchIndices,
  durationsFrom,
  editSchema,
  mapToFormData,
  mapToPlanIds,
  type FormData
} from './form-defaults';
import { submitEditStudy } from './submit-helpers';

interface EditResearchFormProps {
  study: ResearchStudy;
  planDefinitions: PlanDefinition[];
}

/**
 * Edit form for an existing research study.
 *
 * Fetches the study and its PlanDefinitions, maps them to form data,
 * and submits changes via a FHIR transaction bundle.
 */
export default function EditResearchForm({
  study,
  planDefinitions
}: Readonly<EditResearchFormProps>) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state: authState } = useAuth();
  const userInfo = authState?.userInfo;
  const { data: researcherRoles = [] } = useResearcherRoles(userInfo?.fhirId);
  const { data: organizationName = '' } = useOrganizationName(
    userInfo?.organizationId
  );
  const { initialData, planIds, lockedBatchIndices } = useMemo(() => {
    const data = mapToFormData(study, planDefinitions);
    // The study contact is always the signed-in PI's account email; the
    // stored contact is only a fallback when the auth profile has none.
    const withContact = userInfo?.email
      ? { ...data, contactEmail: userInfo.email }
      : data;
    return {
      initialData: withContact,
      planIds: mapToPlanIds(study, planDefinitions),
      lockedBatchIndices: computeLockedBatchIndices(data.batches)
    };
  }, [study, planDefinitions, userInfo?.email]);

  const rawPage = searchParams.get('page');
  const page = parseFormPage(rawPage);

  // Canonicalize: redirect to ?page=title when missing or invalid, preserving id
  const needsCanonicalize = rawPage !== page;
  useEffect(() => {
    if (needsCanonicalize) {
      router.replace(buildEditUrl(searchParams, 'title'));
    }
  }, [needsCanonicalize, router, searchParams]);

  const [isUploadDrawerOpen, setUploadDrawerOpen] = useState(false);

  const form = useForm<FormData>({
    // @type the strict edit schema validates metadata keys FormData keeps optional
    resolver: zodResolver(editSchema) as unknown as Resolver<FormData>,
    defaultValues: initialData
  });

  const {
    register,
    control,
    watch,
    setValue,
    trigger,
    setFocus,
    handleSubmit,
    getValues,
    formState: { errors, isDirty }
  } = form;
  useUnsavedChangesGuard(isDirty);
  const { fields, append, remove } = useFieldArray<FormData>({
    control,
    name: 'batches'
  });

  const title = useWatch({ control, name: 'title' });
  // Read batches from the form values like the register form does. A separate
  // useWatch subscription can lag behind the field array and hand Step3 an
  // undefined row.
  // eslint-disable-next-line react-hooks/incompatible-library
  const watchedBatches = watch('batches');
  // Keep the batches handed to the steps and the preview aligned with the
  // field-array rows. A watched entry that lags behind falls back to its row,
  // so it can never surface an undefined index.
  const batches = useMemo(
    () => fields.map((field, index) => watchedBatches[index] ?? field),
    [fields, watchedBatches]
  );

  // Deep link guard
  const shouldRedirect = page !== 'title' && !title;
  useEffect(() => {
    if (shouldRedirect) router.replace(buildEditUrl(searchParams, 'title'));
  }, [shouldRedirect, router, searchParams]);

  const [customQuestionnaires, setCustomQuestionnaires] = useState<
    QuestionnaireOption[]
  >([]);

  const { data: libraryQs = [] } = useQuery({
    queryKey: ['questionnaire-library'],
    queryFn: fetchLibraryQuestionnaires
  });

  const libraryOptions = useMemo(
    () => libraryOptionsFromQuery(libraryQs),
    [libraryQs]
  );

  const { allQuestionnaireOptions, previewDurations } = useMemo(() => {
    const all = [...libraryOptions, ...customQuestionnaires];
    return {
      allQuestionnaireOptions: all,
      previewDurations: durationsFrom(all)
    };
  }, [libraryOptions, customQuestionnaires]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    poolFromBatches(getValues('batches'))
  );

  const handleSelectLibrary = useCallback(
    (ids: string[]) => {
      const nextIds = uniqueIds(ids);
      const perBatch = applyPoolChange({
        batches: getValues('batches').map(b => b.questionnaireIds),
        previous: selectedIds,
        next: nextIds,
        lockedIndices: lockedBatchIndices
      });
      setSelectedIds(nextIds);
      perBatch.forEach((questionnaireIds, index) => {
        setValue(`batches.${index}.questionnaireIds`, questionnaireIds);
      });
    },
    [getValues, selectedIds, lockedBatchIndices, setValue]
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

  const queryClient = useQueryClient();

  const onSubmitForm = useCallback(
    (data: FormData) => {
      void submitEditStudy({
        study,
        planIds,
        lockedBatchIndices,
        planDefinitions,
        data,
        router,
        queryClient,
        onPartiesResolved: resolved => {
          setValue('sponsorOrganizationId', resolved.sponsorOrganizationId);
          setValue(
            'collaboratorOrganizationIds',
            resolved.collaboratorOrganizationIds ?? []
          );
          setValue('newOrganizations', []);
        }
      });
    },
    [
      study,
      planIds,
      lockedBatchIndices,
      planDefinitions,
      router,
      queryClient,
      setValue
    ]
  );

  const handleOpenUploadDrawer = useCallback(
    () => setUploadDrawerOpen(true),
    []
  );

  const effectivePage: FormPage = shouldRedirect ? 'title' : page;

  const handleNavigate = useCallback(
    (target: FormPage) => router.push(buildEditUrl(searchParams, target)),
    [router, searchParams]
  );

  const formActions = useRegisterFormActions({
    effectivePage,
    trigger,
    setFocus,
    router,
    handleSubmit,
    onSubmitForm,
    navigate: target => {
      router.push(buildEditUrl(searchParams, target));
    }
  });

  return (
    <ResearchFormActionsProvider
      value={{
        mode: 'edit',
        onAdvance: () => {
          void formActions.onAdvance();
        },
        onSubmit: formActions.onSubmit
      }}
    >
      <ResearchFormFabBridge />
      <TitleStepMetadataProvider
        value={{
          groupName: organizationName,
          control,
          researcherRoles,
          piLocked: true
        }}
      >
        <div className='space-y-6'>
          {EditSteps({
            effectivePage,
            title: 'Edit Research',
            studyTitle: title ?? '',
            onNavigate: handleNavigate,
            previewValues: {
              // @type the preview reads a superset of the edit form values
              control: control as unknown as StudyPreviewPaneProps['control'],
              organizationName,
              leadName: userInfo?.fullname,
              durations: previewDurations,
              questionnaireOptions: allQuestionnaireOptions
            },
            register,
            errors,
            libraryOptions,
            availableQuestionnaires: allQuestionnaireOptions.filter(q =>
              selectedIds.includes(q.code)
            ),
            selectedIds,
            handleSelectLibrary,
            handleOpenUploadDrawer,
            fields,
            batches,
            setValue,
            append,
            remove,
            lockedBatchIndices
          })}
        </div>
      </TitleStepMetadataProvider>
      <StudyUploadDrawer
        open={isUploadDrawerOpen}
        onClose={() => setUploadDrawerOpen(false)}
        onUploaded={handleUploaded}
        resolvePublisher={() => userInfo?.fullname ?? 'Researcher'}
      />
    </ResearchFormActionsProvider>
  );
}

export { type FormData } from './form-defaults';
