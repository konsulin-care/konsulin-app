import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const claim = vi.fn();
const claimParams = vi.fn();
vi.mock('@/hooks/useClaimReport', () => ({
  useClaimReport: (params: unknown) => {
    claimParams(params);
    return claim;
  }
}));

import { scanSource } from '@/styles/__tests__/raw-color-scan';
import type { ResearchBatch } from '@/utils/fhir/research';

import { ReportSaveCard } from '../report-save-card';

const NEXT_BATCH: ResearchBatch = {
  id: 'b2',
  start: '2026-09-01',
  end: '2026-09-30',
  questionnaireIds: ['phq-9']
};

const SAVE_HEADLINE =
  'Save your report for free to track your scores across batches.';
const BENEFIT_FINDINGS = "Receive the study's findings";
const BENEFIT_COMPARE = 'Compare your scores in later batches';
const BENEFIT_REMINDER = 'Get reminded when the next batch opens';
const SAVE_EXPIRED =
  'The save window has closed. Your answers still count toward the study but can no longer be linked to you.';

afterEach(() => {
  vi.useRealTimers();
});

describe('ReportSaveCard', () => {
  it('renders the shared headline', () => {
    render(<ReportSaveCard studyId='s1' nextBatch={NEXT_BATCH} />);
    expect(screen.getByTestId('report-save-headline')).toHaveTextContent(
      SAVE_HEADLINE
    );
  });

  it('lists findings always and batch benefits only with a next batch', () => {
    const { unmount } = render(
      <ReportSaveCard studyId='s1' nextBatch={NEXT_BATCH} />
    );
    expect(screen.getByText(BENEFIT_FINDINGS)).toBeInTheDocument();
    expect(screen.getByText(BENEFIT_COMPARE)).toBeInTheDocument();
    expect(screen.getByText(BENEFIT_REMINDER)).toBeInTheDocument();
    unmount();

    render(<ReportSaveCard studyId='s1' nextBatch={null} />);
    expect(screen.getByText(BENEFIT_FINDINGS)).toBeInTheDocument();
    expect(screen.queryByText(BENEFIT_COMPARE)).toBeNull();
    expect(screen.queryByText(BENEFIT_REMINDER)).toBeNull();
  });

  it('shows an HH:MM:SS countdown that ticks down each second', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-01T00:00:00Z'));
    const deadline = Date.now() + 3_723_000;

    render(
      <ReportSaveCard studyId='s1' nextBatch={NEXT_BATCH} deadline={deadline} />
    );
    expect(screen.getByRole('timer')).toHaveTextContent('01:02:03');
    expect(screen.getByTestId('report-save-countdown')).toHaveTextContent(
      '01:02:03'
    );

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('report-save-countdown')).toHaveTextContent(
      '01:02:02'
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('report-save-countdown')).toHaveTextContent(
      '01:02:00'
    );
  });

  it('hides the countdown when no deadline is set', () => {
    render(<ReportSaveCard studyId='s1' nextBatch={NEXT_BATCH} />);
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('shows the expired message and no save button after the deadline', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-01T00:00:00Z'));

    render(
      <ReportSaveCard
        studyId='s1'
        nextBatch={NEXT_BATCH}
        deadline={Date.now() - 1000}
      />
    );
    expect(screen.getByTestId('report-save-expired')).toHaveTextContent(
      SAVE_EXPIRED
    );
    expect(screen.queryByRole('button', { name: 'Save report' })).toBeNull();
  });

  it('shows no level step and no XP', () => {
    render(<ReportSaveCard studyId='s1' nextBatch={NEXT_BATCH} />);
    expect(screen.queryByTestId('report-save-step')).toBeNull();
    expect(screen.queryByTestId('report-save-xp')).toBeNull();
  });

  it('runs the shared claim action from the Save report button', () => {
    render(<ReportSaveCard studyId='s1' nextBatch={NEXT_BATCH} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }));
    expect(claimParams).toHaveBeenCalledWith({ path: '/report?id=s1' });
    expect(claim).toHaveBeenCalledTimes(1);
  });

  it('uses design tokens only', async () => {
    const fs = await import('node:fs/promises');
    const source = await fs.readFile(
      'src/app/report/report-save-card.tsx',
      'utf8'
    );
    expect(scanSource(source)).toEqual([]);
  });
});
