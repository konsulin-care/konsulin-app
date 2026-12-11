import type { FormPage } from '@/app/research/form-pages';
import type { ReadonlyURLSearchParams } from 'next/navigation';

/**
 * Build an edit URL preserving the current `id` search param.
 *
 * @param searchParams - Current URL search params
 * @param page - Target page to navigate to
 * @returns The /research/edit URL with id (if present) and page params
 */
export function buildEditUrl(
  searchParams: ReadonlyURLSearchParams,
  page: FormPage
): string {
  const id = searchParams.get('id');
  const qs = id ? `id=${id}&page=${page}` : `page=${page}`;
  return `/research/edit?${qs}`;
}
