import type { ReadonlyURLSearchParams } from 'next/navigation';

/** Wizard pages of the researcher create/edit study form, in order. */
export const FORM_PAGES = [
  'title',
  'questionnaire',
  'batch',
  'review'
] as const;

/** One page of the researcher create/edit study form. */
export type FormPage = (typeof FORM_PAGES)[number];

const FALLBACK_PAGE: FormPage = 'title';

/**
 * Parse a raw `page` search param into a wizard page.
 *
 * @param raw - Raw search param value, possibly null or unknown
 * @returns The matching page, or `title` when the value is unknown or missing
 */
export function parseFormPage(raw: string | null): FormPage {
  const match = FORM_PAGES.find(page => page === raw);
  return match ?? FALLBACK_PAGE;
}

/**
 * Get the page that follows the given page.
 *
 * @param page - Current wizard page
 * @returns The next page, or the same page when it is the last one
 */
export function nextFormPage(page: FormPage): FormPage {
  const index = FORM_PAGES.indexOf(page);
  return FORM_PAGES[index + 1] ?? page;
}

/**
 * Build a wizard URL for a page, keeping every other search param.
 *
 * @param pathname - Path to navigate to
 * @param searchParams - Current URL search params
 * @param page - Target wizard page
 * @returns The pathname with the current params (minus `page`) plus the new page
 */
export function formPageUrl(
  pathname: string,
  searchParams: ReadonlyURLSearchParams,
  page: FormPage
): string {
  const params = new URLSearchParams();
  searchParams.forEach((value, key) => {
    if (key !== 'page') {
      params.set(key, value);
    }
  });
  params.set('page', page);
  return `${pathname}?${params.toString()}`;
}
