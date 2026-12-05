import type { FindingsFeedItem } from '@/utils/fhir/findings-feed';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import FindingsSection from '../findings-section';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

/**
 * Builds a feed item with a deterministic time slot.
 *
 * @param index - Position used for ids and time.
 * @param participantCount - Optional participant count on the note.
 * @param overrides - Fields to override on the base item.
 * @returns The feed item.
 */
function item(
  index: number,
  participantCount?: number,
  overrides: Partial<FindingsFeedItem> = {}
): FindingsFeedItem {
  return {
    studyId: `study-${index}`,
    studyTitle: `Study ${index}`,
    groupName: 'Konsulin Research',
    text: `Finding number ${index}`,
    time: `2024-03-0${index + 1}T00:00:00Z`,
    participantCount,
    ...overrides
  };
}

describe('FindingsSection', () => {
  it('shows three findings first and Show more reveals the rest', async () => {
    const user = userEvent.setup();
    render(
      <FindingsSection items={[item(0), item(1), item(2), item(3), item(4)]} />
    );

    expect(screen.getAllByTestId('findings-item')).toHaveLength(3);
    expect(screen.queryByText('Finding number 4')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(screen.getAllByTestId('findings-item')).toHaveLength(5);
    expect(screen.getByText('Finding number 4')).toBeInTheDocument();
    expect(screen.queryByTestId('findings-show-more')).toBeNull();
  });

  it('names the section from the catalog copy', () => {
    render(<FindingsSection items={[item(0)]} />);

    expect(screen.getByTestId('findings-section')).toHaveAccessibleName(
      "The study's findings, in everyday language"
    );
  });

  it('shows the participant count in the source line when the feed has one', () => {
    render(<FindingsSection items={[item(0, 42)]} />);

    expect(
      screen.getByText('Study 0 · Konsulin Research · based on 42 participants')
    ).toBeInTheDocument();
  });

  it('omits the count in the source line when the feed has none', () => {
    render(<FindingsSection items={[item(0)]} />);

    expect(screen.getByText('Study 0 · Konsulin Research')).toBeInTheDocument();
  });

  it('shows the honest empty state text without findings', () => {
    render(<FindingsSection items={[]} />);

    expect(
      screen.getByText(
        'No findings yet. Studies are still collecting answers. When a batch closes, the research team posts what they learned here in everyday language, with the number of people it is based on.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByTestId('findings-item')).toBeNull();
  });

  it('shows Batch {index} on a finding mapped to a batch', () => {
    render(<FindingsSection items={[item(0, undefined, { batchIndex: 2 })]} />);

    expect(screen.getByText('Batch 2')).toBeInTheDocument();
    expect(screen.getByTestId('findings-batch')).toBeInTheDocument();
  });

  it('renders a locked finding as a blurred placeholder without its text', () => {
    render(
      <FindingsSection
        items={[
          item(0, undefined, { locked: true, text: 'Hidden secret finding' })
        ]}
      />
    );

    expect(
      screen.getByText('Join this study to read its findings.')
    ).toBeInTheDocument();
    const placeholder = screen.getByTestId('findings-locked');
    expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    expect(placeholder.className).toContain('blur-sm');
    expect(placeholder.className).toContain('select-none');
    expect(placeholder.children).toHaveLength(2);
    expect(screen.queryByText(/Hidden secret finding/)).toBeNull();
    expect(screen.queryByTestId('findings-text')).toBeNull();
  });

  it('renders finding text as markdown so bold becomes a strong element', () => {
    render(
      <FindingsSection
        items={[item(0, undefined, { text: 'Feeling **bold** today' })]}
      />
    );

    const text = screen.getByTestId('findings-text');
    expect(text.querySelector('strong')).toHaveTextContent('bold');
  });
});
