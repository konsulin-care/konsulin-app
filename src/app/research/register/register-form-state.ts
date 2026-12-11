'use client';

import type { ResearcherRole } from '@/services/api/researcher-roles';
import type { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { canAdvanceOnTitlePage } from '../can-advance';
import { FORM_PAGES, parseFormPage, type FormPage } from '../form-pages';
import type { FormData } from './research-form';

/** Pages of the register flow. */
export type RegisterPage = FormPage;

/** Pages accepted by the `?page=` query. */
export const VALID_PAGES = new Set<RegisterPage>(FORM_PAGES);

/** Empty register form, including empty study parties. */
export const EMPTY_FORM: FormData = {
  title: '',
  description: '',
  targetParticipants: undefined,
  researchQuestion: '',
  whoCanJoin: '',
  ethicsStatus: 'applying',
  ethicsReference: '',
  sharesFindings: false,
  principalInvestigatorRoleId: '',
  contactEmail: '',
  sponsorOrganizationId: undefined,
  collaboratorRoleIds: [],
  collaboratorOrganizationIds: [],
  newOrganizations: [],
  batches: [{ startDate: '', endDate: '', questionnaireIds: [] }]
};

/** Auth fields the register form reads from the signed-in user. */
export interface AuthDefaultsInput {
  userInfo?: {
    fhirId?: string;
    organizationId?: string;
    fullname?: string;
    email?: string;
  };
}

/** Defaults the register form derives from the signed-in user. */
export interface AuthDefaults {
  userId: string | undefined;
  organizationId: string | undefined;
  leadName: string | undefined;
  contactEmail: string;
  storageKey: string;
}

/** Values shown in the study preview, with their fallbacks applied. */
export interface PreviewFacts {
  question: string;
  lead: string;
  ethicsStatus: 'applying' | 'approved' | 'exempt';
  sharesFindings: boolean;
}

/** Default study parties derived from the caller's researcher roles. */
export interface PartiesDefaults {
  principalInvestigatorRoleId: string;
  contactEmail: string;
  sponsorOrganizationId: string | undefined;
  collaboratorRoleIds: string[];
  collaboratorOrganizationIds: string[];
}

type PreviewValues = Pick<
  FormData,
  'researchQuestion' | 'ethicsStatus' | 'sharesFindings'
>;

type FormSetValue = UseFormReturn<FormData>['setValue'];
type FormGetValues = UseFormReturn<FormData>['getValues'];

/**
 * Read the signed-in user's defaults without touching React context.
 * @param authState - auth state, possibly with a userInfo object
 * @returns user id, organization, name, email and the draft storage key
 */
export function readAuthDefaults(
  authState: AuthDefaultsInput | null | undefined
): AuthDefaults {
  const userId = authState?.userInfo?.fhirId;
  return {
    userId,
    organizationId: authState?.userInfo?.organizationId,
    leadName: authState?.userInfo?.fullname,
    contactEmail: authState?.userInfo?.email ?? '',
    storageKey: `research-form-${userId ?? 'anonymous'}`
  };
}

/**
 * Build the preview values with their display fallbacks.
 * @param values - watched form values
 * @param lead - signed-in user name
 * @returns question, lead, ethics status and findings flag
 */
export function buildPreviewFacts(
  values: PreviewValues,
  lead: string | undefined
): PreviewFacts {
  return {
    question: values.researchQuestion ?? '',
    lead: lead ?? '',
    ethicsStatus: values.ethicsStatus ?? 'applying',
    sharesFindings: values.sharesFindings ?? false
  };
}

/**
 * Derive study parties defaults from the caller's researcher roles.
 * @param roles - active researcher roles, first role wins
 * @param contactEmail - signed-in user email
 * @returns party defaults for the register form
 */
export function partiesDefaults(
  roles: ResearcherRole[],
  contactEmail: string
): PartiesDefaults {
  const first = roles[0];
  return {
    principalInvestigatorRoleId: first?.id ?? '',
    contactEmail,
    sponsorOrganizationId: first?.organizationId,
    collaboratorRoleIds: [],
    collaboratorOrganizationIds: []
  };
}

/**
 * Fill blank party fields with the caller's researcher-role defaults.
 * @param roles - active researcher roles
 * @param contactEmail - signed-in user email
 * @param form - the register form, or undefined before it exists
 * @returns the party defaults
 */
export function usePartiesDefaults(
  roles: ResearcherRole[],
  contactEmail: string,
  form: { setValue: FormSetValue; getValues: FormGetValues }
): PartiesDefaults {
  const defaults = useMemo(
    () => partiesDefaults(roles, contactEmail),
    [roles, contactEmail]
  );

  useEffect(() => {
    if (
      !form.getValues('principalInvestigatorRoleId') &&
      defaults.principalInvestigatorRoleId
    ) {
      form.setValue(
        'principalInvestigatorRoleId',
        defaults.principalInvestigatorRoleId
      );
    }
    if (!form.getValues('contactEmail') && defaults.contactEmail) {
      form.setValue('contactEmail', defaults.contactEmail);
    }
    if (
      !form.getValues('sponsorOrganizationId') &&
      defaults.sponsorOrganizationId
    ) {
      form.setValue('sponsorOrganizationId', defaults.sponsorOrganizationId);
    }
  }, [defaults, form]);

  return defaults;
}

/** Hydrate partial form data from localStorage. */
export function loadFromStorage(key: string): Partial<FormData> | null {
  try {
    const stored = localStorage.getItem(key) ?? 'null';
    return JSON.parse(stored) as Partial<FormData> | null;
  } catch {
    return null;
  }
}

/**
 * Keep the page query canonical and guard deep links with too little data.
 * @param rawPage - raw `?page=` value
 * @param title - current study title
 * @param router - app router
 * @returns the canonical page and the page to render
 */
export function usePageGuards(
  rawPage: string | null,
  title: string | undefined,
  router: ReturnType<typeof useRouter>
) {
  const page = parseFormPage(rawPage);
  const needsCanonicalize = rawPage !== page;
  const shouldRedirect = page !== 'title' && !title;
  useEffect(() => {
    if (needsCanonicalize || shouldRedirect) {
      router.replace('/research/register?page=title');
    }
  }, [needsCanonicalize, shouldRedirect, router]);
  return { page, effectivePage: shouldRedirect ? 'title' : page };
}

/**
 * Persist the draft to localStorage after the first render.
 * @param storageKey - per-user draft key
 * @param values - current form values
 * @param page - current page
 */
export function useDraftPersistence(
  storageKey: string,
  values: FormData,
  page: RegisterPage
) {
  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      // First mount only hydrates the stored draft: there is no timer to clear.
      return () => {
        /* no cleanup needed on the first mount */
      };
    }
    const id = setTimeout(() => {
      localStorage.setItem(storageKey, JSON.stringify({ ...values, page }));
    }, 500);
    return () => clearTimeout(id);
  }, [values, page, storageKey]);
}

/** Inputs of the register form's FAB actions. */
export interface RegisterFormActionsOptions {
  effectivePage: RegisterPage;
  title: string | undefined;
  description: string | undefined;
  target: number | undefined;
  question: string | undefined;
  ethicsStatus: string | undefined;
  selectedCount: number;
  trigger: UseFormReturn<FormData>['trigger'];
  router: ReturnType<typeof useRouter>;
  handleSubmit: UseFormReturn<FormData>['handleSubmit'];
  onSubmitForm: (data: FormData) => Promise<void>;
}

/**
 * Build the register form's advance and submit actions.
 * @param options - page, watched values and form callbacks
 * @returns the memoized form actions
 */
export function useRegisterFormActions(options: RegisterFormActionsOptions): {
  canAdvance: boolean;
  onAdvance: () => Promise<void>;
  onSubmit: () => void;
} {
  const { effectivePage, trigger, router, handleSubmit, onSubmitForm } =
    options;
  const available =
    effectivePage === 'title'
      ? canAdvanceOnTitlePage({
          title: options.title,
          description: options.description,
          target: options.target,
          question: options.question,
          ethicsStatus: options.ethicsStatus
        })
      : options.selectedCount > 0;

  const onAdvance = useCallback(async () => {
    if (effectivePage === 'title') {
      const valid = await trigger(['title', 'description']);
      if (valid) {
        router.push('/research/register?page=questionnaire');
      }
      return;
    }
    if (effectivePage === 'questionnaire') {
      router.push('/research/register?page=batch');
      return;
    }
    if (effectivePage === 'batch') {
      router.push('/research/register?page=review');
    }
  }, [effectivePage, trigger, router]);

  const onSubmit = useCallback(() => {
    void handleSubmit(onSubmitForm)();
  }, [handleSubmit, onSubmitForm]);

  return useMemo(
    () => ({ canAdvance: available, onAdvance, onSubmit }),
    [available, onAdvance, onSubmit]
  );
}
