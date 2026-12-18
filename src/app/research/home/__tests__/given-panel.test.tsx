import { render, screen } from '@testing-library/react';
import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it, vi } from 'vitest';
import GivenPanel, { type GivenPanelProps } from '../given-panel';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/app/research/collective-goal', () => ({
  CollectiveGoal: ({ study }: { study: ResearchStudy }) => (
    <div data-testid='collective-goal' data-study={study.id} />
  )
}));

const UP_NEXT_STUDY: ResearchStudy = {
  resourceType: 'ResearchStudy',
  id: 'up-next-study',
  status: 'active',
  title: 'Up next study'
};

/**
 * Renders the given panel with defaults for the option under test.
 *
 * @param overrides - Prop overrides.
 * @returns The render result.
 */
function renderPanel(overrides: Partial<GivenPanelProps> = {}) {
  return render(
    <GivenPanel
      totals={{ questionnairesShared: 4, minutes: 32, studies: 2 }}
      findingsToRead={3}
      upNextStudy={UP_NEXT_STUDY}
      isGuest={false}
      {...overrides}
    />
  );
}

describe('GivenPanel', () => {
  it('shows questionnaires done, studies joined and findings to read', () => {
    renderPanel();

    expect(screen.getByText('What you have given')).toBeInTheDocument();
    expect(screen.getByText('Questionnaires done')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Studies joined')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Findings to read')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('renders stat values with the metric and tabular numerals classes', () => {
    renderPanel();

    for (const value of ['4', '2', '3']) {
      const stat = screen.getByText(value);
      expect(stat).toHaveClass('text-metric', 'tabular-nums');
      expect(stat).not.toHaveClass('text-2xl', 'leading-tight', 'font-bold');
    }
  });

  it('shows the collective count for the up-next study to patients', () => {
    renderPanel();

    expect(screen.getByTestId('collective-goal')).toHaveAttribute(
      'data-study',
      'up-next-study'
    );
  });

  it('renders the collective goal for guests when an up-next study exists', () => {
    renderPanel({ isGuest: true });

    expect(screen.getByTestId('collective-goal')).toHaveAttribute(
      'data-study',
      'up-next-study'
    );
    expect(screen.getByText('What you have given')).toBeInTheDocument();
  });
});
