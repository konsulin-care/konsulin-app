import type { FindingsFeedItem } from '@/utils/fhir/findings-feed';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import FindingsSection from '../findings-section';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

/**
 * Builds a feed item with a deterministic thread and time slot.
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
    threadId: `thread-${index}`,
    ...overrides
  };
}

describe('FindingsSection', () => {
  it('splits items into a joined shelf and an unlock shelf with joined first', () => {
    render(
      <FindingsSection
        items={[
          item(0, undefined, { locked: true }),
          item(1),
          item(2, undefined, { locked: true })
        ]}
      />
    );

    const joined = screen.getByTestId('findings-shelf-joined');
    const unlock = screen.getByTestId('findings-shelf-locked');

    expect(within(joined).getAllByTestId('findings-thread')).toHaveLength(1);
    expect(within(unlock).getAllByTestId('findings-thread')).toHaveLength(2);
    expect(
      joined.compareDocumentPosition(unlock) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(within(unlock).queryByText('Finding number 1')).toBeNull();
  });

  it('renders one card per thread with an earlier-updates disclosure that reveals the older posts', async () => {
    const user = userEvent.setup();
    render(
      <FindingsSection
        items={[
          item(0, undefined, {
            threadId: 'thread-a',
            time: '2024-03-03T00:00:00Z',
            text: 'Newest update'
          }),
          item(1, undefined, {
            threadId: 'thread-a',
            time: '2024-03-02T00:00:00Z',
            text: 'Older update'
          }),
          item(2, undefined, {
            threadId: 'thread-a',
            time: '2024-03-01T00:00:00Z',
            text: 'Oldest update'
          }),
          item(3, undefined, { text: 'Other thread' })
        ]}
      />
    );

    expect(screen.getAllByTestId('findings-thread')).toHaveLength(2);
    expect(screen.getAllByTestId('finding-card')).toHaveLength(2);
    expect(screen.queryByText('Older update')).toBeNull();
    expect(screen.queryByText('Oldest update')).toBeNull();

    const toggle = screen.getByRole('button', {
      name: 'Earlier updates (2)'
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);

    expect(screen.getByText('Older update')).toBeInTheDocument();
    expect(screen.getByText('Oldest update')).toBeInTheDocument();
    expect(screen.getAllByTestId('finding-card')).toHaveLength(4);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows the show-more button once more threads exist than the visible limit', async () => {
    const user = userEvent.setup();
    render(
      <FindingsSection items={[item(0), item(1), item(2), item(3), item(4)]} />
    );

    expect(screen.getAllByTestId('findings-thread')).toHaveLength(3);
    expect(screen.queryByText('Finding number 4')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(screen.getAllByTestId('findings-thread')).toHaveLength(5);
    expect(screen.getByText('Finding number 4')).toBeInTheDocument();
    expect(screen.queryByTestId('findings-show-more')).toBeNull();
  });

  it('names the section from the catalog copy', () => {
    render(<FindingsSection items={[item(0)]} />);

    expect(screen.getByTestId('findings-section')).toHaveAccessibleName(
      "The study's findings, in everyday language"
    );
  });

  it('keeps the sponsor, batch index and participant count on a locked card and invites the reader to join', () => {
    render(
      <FindingsSection
        items={[
          item(0, 42, {
            locked: true,
            batchIndex: 2,
            text: 'Hidden secret finding'
          })
        ]}
      />
    );

    expect(screen.getByTestId('finding-card-sponsor')).toHaveTextContent(
      'Konsulin Research'
    );
    expect(screen.getByTestId('finding-card-batch')).toHaveTextContent(
      'Batch 2'
    );
    expect(screen.getByTestId('finding-card-footer')).toHaveTextContent(
      '42 participants'
    );
    expect(screen.queryByText(/Hidden secret finding/)).toBeNull();

    const join = screen.getByTestId('finding-card-join');
    expect(join).toHaveTextContent('Join this study to read the findings');
    expect(join).toHaveAttribute('href', '/study?id=study-0');
  });

  it('shows the honest empty state text without findings', () => {
    render(<FindingsSection items={[]} />);

    expect(
      screen.getByText(
        'No findings yet. Studies are still collecting answers. When a batch closes, the research team posts what they learned here in everyday language, with the number of people it is based on.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByTestId('findings-thread')).toBeNull();
  });

  it('renders finding text as markdown so bold becomes a strong element', () => {
    render(
      <FindingsSection
        items={[item(0, undefined, { text: 'Feeling **bold** today' })]}
      />
    );

    const text = screen.getByTestId('finding-post-body');
    expect(text.querySelector('strong')).toHaveTextContent('bold');
  });
});
