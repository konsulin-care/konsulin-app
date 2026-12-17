import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { render, screen } from '@testing-library/react';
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

const { shareProps } = vi.hoisted(() => ({
  shareProps: { current: null as null | { recruitmentOrganizationId?: string } }
}));

vi.mock('@/app/research/researcher/study-share-button', () => ({
  default: (props: {
    studyId: string;
    recruitmentOrganizationId?: string;
    variant: string;
  }) => {
    shareProps.current = props;
    return (
      <button type='button' aria-label='Share study link'>
        Share
      </button>
    );
  }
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
  it('renders the share icon button labelled Share study link', () => {
    render(
      <ManageHeader
        study={STUDY}
        status={{ kind: 'open', closesOn: '2026-02-28' }}
      />
    );

    expect(
      screen.getByRole('button', { name: 'Share study link' })
    ).toBeInTheDocument();
  });

  it('forwards recruitmentOrganizationId to the StudyShareButton', () => {
    render(
      <ManageHeader
        study={STUDY}
        status={{ kind: 'open', closesOn: '2026-02-28' }}
        recruitmentOrganizationId='org-3'
      />
    );

    expect(shareProps.current?.recruitmentOrganizationId).toBe('org-3');
  });

  it('renders the status chip and share button without a back link or heading', () => {
    render(
      <ManageHeader
        study={STUDY}
        status={{ kind: 'open', closesOn: '2026-02-28' }}
      />
    );

    expect(screen.getByTestId('study-status-chip')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Share study link' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('renders no Edit study link and no Export data button', () => {
    render(
      <ManageHeader
        study={STUDY}
        status={{ kind: 'open', closesOn: '2026-02-28' }}
      />
    );

    expect(
      screen.queryByRole('link', { name: 'Edit study' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Export data' })
    ).not.toBeInTheDocument();
  });
});
