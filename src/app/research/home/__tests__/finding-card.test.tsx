import type { FindingsFeedItem } from '@/utils/fhir/findings-feed';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FindingCard from '../finding-card';

const { mockLocale } = vi.hoisted(() => ({
  mockLocale: { current: 'en' as 'en' | 'id' }
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => mockLocale.current }));

/**
 * Builds a feed item with deterministic study identity and dates.
 *
 * @param overrides - Fields to override on the base item.
 * @returns The feed item.
 */
function item(overrides: Partial<FindingsFeedItem> = {}): FindingsFeedItem {
  return {
    studyId: 'study-1',
    studyTitle: 'Sleep and Mood',
    groupName: 'Konsulin Research',
    text: 'Feeling **better** after the batch.',
    time: '2026-03-01T12:00:00Z',
    participantCount: 42,
    batchIndex: 2,
    locked: false,
    ...overrides
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-02T12:00:00Z'));
  mockLocale.current = 'en';
});

afterEach(() => {
  vi.useRealTimers();
});

describe('FindingCard', () => {
  it('renders the study title as a link to /study?id=<studyId> with the sponsor kicker, batch index and a joined or locked chip', () => {
    const { rerender } = render(<FindingCard item={item()} />);

    const title = screen.getByTestId('finding-card-title');
    expect(title).toHaveTextContent('Sleep and Mood');
    expect(title).toHaveAttribute('href', '/study?id=study-1');
    const heading = title.closest('h3');
    expect(heading?.className).toContain('text-card-title');
    expect(heading?.className).not.toContain('text-base');
    expect(heading?.className).not.toContain('font-bold');
    expect(screen.getByTestId('finding-card-sponsor')).toHaveTextContent(
      'Konsulin Research'
    );
    expect(screen.getByTestId('finding-card-batch')).toHaveTextContent(
      'Batch 2'
    );

    const joined = screen.getByTestId('finding-card-chip');
    expect(joined).toHaveAttribute('data-state', 'joined');
    expect(joined).toHaveTextContent('Shared');

    rerender(<FindingCard item={item({ locked: true })} />);

    const locked = screen.getByTestId('finding-card-chip');
    expect(locked).toHaveAttribute('data-state', 'locked');
    expect(locked).toHaveTextContent('(locked)');
  });

  it('renders the post head with the study identity and relative posted time, the markdown body and a count-only footer', () => {
    render(<FindingCard item={item()} />);

    const head = screen.getByTestId('finding-post-head');
    expect(within(head).getByTestId('finding-card-title')).toHaveTextContent(
      'Sleep and Mood'
    );
    expect(within(head).getByTestId('finding-card-sponsor')).toHaveTextContent(
      'Konsulin Research'
    );
    expect(within(head).getByTestId('finding-card-batch')).toHaveTextContent(
      'Batch 2'
    );
    expect(within(head).getByTestId('finding-card-time')).toHaveTextContent(
      '1d ago'
    );

    const body = screen.getByTestId('finding-post-body');
    expect(body).toHaveTextContent('Feeling better after the batch.');
    expect(body.querySelector('strong')).toHaveTextContent('better');

    const footer = screen.getByTestId('finding-post-footer');
    expect(footer).toHaveTextContent('42 participants');
    expect(footer).not.toHaveTextContent('Posted');
    expect(screen.getByTestId('finding-card-footer')).toHaveTextContent(
      '42 participants'
    );
  });

  it('omits the footer when the participant count is hidden', () => {
    render(<FindingCard item={item({ participantCount: undefined })} />);

    expect(screen.queryByTestId('finding-card-footer')).toBeNull();
    expect(screen.queryByTestId('finding-post-footer')).toBeNull();
  });

  it('renders a blurred body and a join-to-read link to the study for a locked finding while keeping title, batch index and count visible', () => {
    render(
      <FindingCard
        item={item({ locked: true, text: 'Hidden secret finding' })}
      />
    );

    const blurred = screen.getByTestId('finding-card-locked-body');
    expect(blurred).toHaveAttribute('aria-hidden', 'true');
    expect(blurred.className).toContain('blur-sm');
    expect(blurred.className).toContain('select-none');

    expect(screen.queryByText(/Hidden secret finding/)).toBeNull();
    expect(screen.queryByTestId('finding-post-body')).toBeNull();

    expect(screen.getByTestId('finding-card-title')).toHaveTextContent(
      'Sleep and Mood'
    );
    expect(screen.getByTestId('finding-card-batch')).toHaveTextContent(
      'Batch 2'
    );

    const footer = screen.getByTestId('finding-card-footer');
    expect(footer).toBeVisible();
    expect(footer).toHaveTextContent('42 participants');
    expect(screen.getByTestId('finding-card-time')).toHaveTextContent('1d ago');

    const join = screen.getByTestId('finding-card-join');
    expect(join).toHaveTextContent('Join this study to read the findings');
    expect(join).toHaveAttribute('href', '/study?id=study-1');
  });
});
