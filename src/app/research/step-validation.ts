import type { FieldErrors } from 'react-hook-form';
import { FORM_PAGES, type FormPage } from './form-pages';

/** Form fields validated on each wizard page, keyed by page. */
export const STEP_FIELDS: Record<'title' | 'batch', string[]> = {
  title: [
    'title',
    'description',
    'targetParticipants',
    'researchQuestion',
    'whoCanJoin',
    'ethicsStatus',
    'ethicsReference',
    'sharesFindings',
    'contactEmail',
    'sponsorOrganizationId',
    'collaboratorRoleIds',
    'collaboratorOrganizationIds',
    'principalInvestigatorRoleId'
  ],
  batch: ['batches']
};

function fieldsForPage(page: FormPage): string[] | undefined {
  return page in STEP_FIELDS
    ? STEP_FIELDS[page as keyof typeof STEP_FIELDS]
    : undefined;
}

function pageForField(field: string): FormPage | undefined {
  return FORM_PAGES.find(page =>
    fieldsForPage(page)?.some(
      name => field === name || field.startsWith(`${name}.`)
    )
  );
}

/**
 * Collect the wizard pages that carry at least one validation error.
 *
 * @param errors - React Hook Form errors keyed by field path
 * @returns Pages with errors, ordered as in `FORM_PAGES`
 */
export function pagesWithErrors(errors: FieldErrors): FormPage[] {
  const pages = new Set<FormPage>();
  for (const field of Object.keys(errors)) {
    const page = pageForField(field);
    if (page) {
      pages.add(page);
    }
  }
  return FORM_PAGES.filter(page => pages.has(page));
}

/**
 * Find the earliest wizard page that carries a validation error.
 *
 * @param errors - React Hook Form errors keyed by field path
 * @returns The first invalid page in `FORM_PAGES` order, or undefined when valid
 */
export function firstInvalidPage(errors: FieldErrors): FormPage | undefined {
  return pagesWithErrors(errors)[0];
}
