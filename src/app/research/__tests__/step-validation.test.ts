import type { FieldErrors } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import {
  STEP_FIELDS,
  firstInvalidPage,
  pagesWithErrors
} from '../step-validation';

function errorsOf(...fields: string[]): FieldErrors {
  return Object.fromEntries(
    fields.map(field => [field, { type: 'required', message: 'required' }])
  ) as FieldErrors;
}

describe('STEP_FIELDS', () => {
  it('maps the title page fields', () => {
    expect(STEP_FIELDS.title).toContain('title');
    expect(STEP_FIELDS.title).toContain('description');
    expect(STEP_FIELDS.title).toContain('targetParticipants');
    expect(STEP_FIELDS.title).toContain('principalInvestigatorRoleId');
  });

  it('maps the batch page fields', () => {
    expect(STEP_FIELDS.batch).toEqual(['batches']);
  });
});

describe('pagesWithErrors', () => {
  it('returns title for errors on title-page fields', () => {
    expect(pagesWithErrors(errorsOf('title'))).toEqual(['title']);
    expect(pagesWithErrors(errorsOf('contactEmail'))).toEqual(['title']);
  });

  it('returns batch for errors under batches', () => {
    expect(pagesWithErrors(errorsOf('batches'))).toEqual(['batch']);
    expect(pagesWithErrors(errorsOf('batches.0.startDate'))).toEqual(['batch']);
  });

  it('returns every affected page in wizard order', () => {
    expect(pagesWithErrors(errorsOf('batches', 'description'))).toEqual([
      'title',
      'batch'
    ]);
  });

  it('returns an empty list when there are no recognised errors', () => {
    expect(pagesWithErrors(errorsOf())).toEqual([]);
    expect(pagesWithErrors(errorsOf('questionnaireIds'))).toEqual([]);
  });
});

describe('firstInvalidPage', () => {
  it('returns the earliest page with errors', () => {
    expect(firstInvalidPage(errorsOf('batches'))).toBe('batch');
    expect(firstInvalidPage(errorsOf('batches', 'title'))).toBe('title');
  });

  it('returns undefined when there are no errors', () => {
    expect(firstInvalidPage(errorsOf())).toBeUndefined();
  });
});
