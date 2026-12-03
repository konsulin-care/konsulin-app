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
});
