import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ManageHeader from '../manage-header';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn() }
}));

/** Study fixture with a single open batch. */
const STUDY: ResearchStudyWithBatches = {
  study: {
    resourceType: 'ResearchStudy',
    id: 'study-1',
    status: 'active',
    title: 'Sleep and Mood',
    sponsor: { display: 'Konsulin Lab' }
  },
  batches: [
    {
      id: 'batch-1',
      start: '2026-02-01',
      end: '2026-02-28',
      questionnaireIds: []
    }
  ],
  currentBatch: null,
  daysRemaining: 0
};

describe('ManageHeader', () => {
  it('renders the share icon button and an edit icon link labelled Edit study', () => {
    render(
      <ManageHeader
        study={STUDY}
        status={{ kind: 'open', closesOn: '2026-02-28' }}
      />
    );

    expect(
      screen.getByRole('button', { name: 'Share study link' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit study' })).toHaveAttribute(
      'href',
      '/research/edit?id=study-1&page=title'
    );
  });

  it('reveals the coming-soon status when the Export data button is clicked', () => {
    render(
      <ManageHeader
        study={STUDY}
        status={{ kind: 'open', closesOn: '2026-02-28' }}
      />
    );

    const exportButton = screen.getByRole('button', { name: 'Export data' });
    expect(exportButton).toHaveClass('bg-primary');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.click(exportButton);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Export is coming soon.'
    );
  });
});
