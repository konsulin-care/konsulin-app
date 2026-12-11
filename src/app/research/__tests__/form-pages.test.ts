import { describe, expect, it } from 'vitest';
import {
  FORM_PAGES,
  formPageUrl,
  nextFormPage,
  parseFormPage
} from '../form-pages';

function makeSearchParams(str: string): URLSearchParams {
  return new URLSearchParams(str);
}

describe('FORM_PAGES', () => {
  it('lists the wizard pages in order', () => {
    expect(FORM_PAGES).toEqual(['title', 'questionnaire', 'batch', 'review']);
  });
});

describe('parseFormPage', () => {
  it('returns each known page', () => {
    expect(parseFormPage('title')).toBe('title');
    expect(parseFormPage('questionnaire')).toBe('questionnaire');
    expect(parseFormPage('batch')).toBe('batch');
    expect(parseFormPage('review')).toBe('review');
  });

  it('falls back to title for unknown or missing values', () => {
    expect(parseFormPage('unknown')).toBe('title');
    expect(parseFormPage('')).toBe('title');
    expect(parseFormPage(null)).toBe('title');
  });
});

describe('nextFormPage', () => {
  it('advances through the pages in order', () => {
    expect(nextFormPage('title')).toBe('questionnaire');
    expect(nextFormPage('questionnaire')).toBe('batch');
    expect(nextFormPage('batch')).toBe('review');
  });

  it('stays on the review page', () => {
    expect(nextFormPage('review')).toBe('review');
  });
});

describe('formPageUrl', () => {
  it('sets the page and keeps existing params', () => {
    const params = makeSearchParams('id=study-1&page=title');
    expect(formPageUrl('/research/edit', params as never, 'review')).toBe(
      '/research/edit?id=study-1&page=review'
    );
  });

  it('works when no params are present', () => {
    expect(
      formPageUrl('/research/register', makeSearchParams('') as never, 'batch')
    ).toBe('/research/register?page=batch');
  });
});
