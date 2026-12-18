import enPageHeader from '@/messages/en/page-header.json';
import idPageHeader from '@/messages/id/page-header.json';
import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';

const en = createTranslator({
  locale: 'en',
  messages: { 'page-header': enPageHeader }
});
const id = createTranslator({
  locale: 'id',
  messages: { 'page-header': idPageHeader }
});

const SHARED_KEYS = ['open_menu', 'close_menu', 'delete_count'] as const;

const HEADER_KEYS = [
  'breadcrumb',
  'show_path',
  'back_to',
  'leave_unsaved',
  'title_assessment_result',
  'title_soap_report',
  'title_journaling',
  'title_manage_practitioners',
  'title_clinic',
  'title_record_detail',
  'title_notes_from',
  'title_edit_record',
  'title_new_study',
  'title_edit_study',
  'title_session',
  'subtitle_studies',
  'subtitle_sessions',
  'subtitle_records',
  'subtitle_assessments',
  'subtitle_clinics',
  'subtitle_locations',
  'subtitle_questions',
  'subtitle_sessions_today',
  'subtitle_batches',
  'subtitle_step'
] as const;

const HOME_QUOTE_POOLS = [
  'researcher',
  'researcher_long',
  'participant',
  'participant_long'
] as const;

describe('page-header messages', () => {
  it('interpolates delete_count in both locales', () => {
    expect(en('page-header.delete_count', { count: 3 })).toBe('Delete (3)');
    expect(id('page-header.delete_count', { count: 3 })).toBe('Hapus (3)');
  });

  it('defines the same shared keys in both locales', () => {
    const enKeys = Object.keys(enPageHeader);
    const idKeys = Object.keys(idPageHeader);

    for (const key of SHARED_KEYS) {
      expect(enKeys).toContain(key);
      expect(idKeys).toContain(key);
    }
  });

  it('defines every header key in both locales', () => {
    const enKeys = Object.keys(enPageHeader);
    const idKeys = Object.keys(idPageHeader);

    for (const key of HEADER_KEYS) {
      expect(enKeys).toContain(key);
      expect(idKeys).toContain(key);
    }
  });

  it('formats subtitle_studies plurals', () => {
    expect(en('page-header.subtitle_studies', { count: 1 })).toBe('1 study');
    expect(en('page-header.subtitle_studies', { count: 3 })).toBe('3 studies');
    expect(id('page-header.subtitle_studies', { count: 3 })).toBe('3 studi');
  });

  it('formats subtitle_step in both locales', () => {
    expect(en('page-header.subtitle_step', { current: 2, total: 4 })).toBe(
      'Step 2 of 4'
    );
    expect(id('page-header.subtitle_step', { current: 2, total: 4 })).toBe(
      'Langkah 2 dari 4'
    );
  });

  it('replaces the greeting with home_quotes pools of equal length per locale', () => {
    expect(enPageHeader).not.toHaveProperty('subtitle_greeting');
    expect(idPageHeader).not.toHaveProperty('subtitle_greeting');

    for (const pool of HOME_QUOTE_POOLS) {
      const enQuotes = enPageHeader.home_quotes[pool];
      const idQuotes = idPageHeader.home_quotes[pool];
      expect(enQuotes.length).toBeGreaterThan(0);
      expect(idQuotes).toHaveLength(enQuotes.length);
      expect(enQuotes.every(quote => quote.trim() !== '')).toBe(true);
      expect(idQuotes.every(quote => quote.trim() !== '')).toBe(true);
    }
  });
});
