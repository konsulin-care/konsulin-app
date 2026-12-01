import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TakePartPanel } from '../take-part-panel';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('TakePartPanel', () => {
  it('shows only the helper for a viewer who has not joined', () => {
    render(<TakePartPanel studyId='s1' isJoined={false} />);
    expect(
      screen.getByText(
        'You will read what taking part means before anything is shared.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders no take-part or continue button for a joined viewer', () => {
    render(<TakePartPanel studyId='s1' isJoined />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Continue, about 5 min')).toBeNull();
    expect(screen.queryByText('Start')).toBeNull();
  });

  it('shows the next batch date when none is open', () => {
    render(
      <TakePartPanel studyId='s1' isJoined={false} nextBatchOpens='1 Jun' />
    );
    expect(screen.getByText('Next batch opens 1 Jun')).toBeInTheDocument();
  });

  it('shows no take-part button when closed', () => {
    render(<TakePartPanel studyId='s1' isJoined={false} isClosed />);
    expect(screen.getByText('Closed')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows the note and Manage study for the lead', () => {
    render(<TakePartPanel studyId='s1' isJoined={false} isLead />);
    expect(
      screen.getByText('This is the page participants see from the study link.')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage study' })).toHaveAttribute(
      'href',
      '/research/edit?id=s1&page=title'
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows thanks and the report link when the batch is complete', () => {
    render(<TakePartPanel studyId='s1' isJoined batchComplete isRepeated />);
    expect(
      screen.getByText('Shared for this batch. Thank you.')
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The next batch will show up on your home page when it opens.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'See your report' })
    ).toHaveAttribute('href', '/report?id=s1');
  });
});
