import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { FhirExtensionUrls } from '@/utils/fhir/extensions';
import type { ResearchBatch } from '@/utils/fhir/research';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { render, screen, within } from '@testing-library/react';
import type { Annotation, Extension } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TimelineSummary from '../timeline-summary';

const { mockLocale } = vi.hoisted(() => ({
  mockLocale: { current: 'en' as 'en' | 'id' }
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => mockLocale.current }));

const TODAY = '2026-02-10';

/**
 * Builds a batch window fixture.
 *
 * @param id - Batch id.
 * @param start - Inclusive window start.
 * @param end - Inclusive window end.
 * @returns The batch fixture.
 */
function batch(id: string, start: string, end: string): ResearchBatch {
  return { id, start, end, questionnaireIds: ['phq2'] };
}

/**
 * Builds a note mapped to a batch.
 *
 * @param batchId - Batch the finding belongs to.
 * @param text - Finding text.
 * @param time - Finding timestamp.
 * @returns The annotated note.
 */
function batchNote(batchId: string, text: string, time: string): Annotation {
  const extension: Extension[] = [
    {
      url: FhirExtensionUrls.findingBatch,
      valueReference: { reference: `PlanDefinition/${batchId}` }
    }
  ];
  return { text, time, extension };
}

/**
 * Builds a study with a closed, an open and an upcoming batch.
 *
 * @param notes - Findings stored on the study.
 * @returns The study fixture.
 */
function makeStudy(notes: Annotation[] = []): ResearchStudyWithBatches {
  const closed = batch('batch-1', '2026-01-01', '2026-01-31');
  const open = batch('batch-2', '2026-02-01', '2026-02-28');
  const upcoming = batch('batch-3', '2026-03-01', '2026-03-31');
  return {
    study: setResearchTarget(
      {
        resourceType: 'ResearchStudy',
        id: 'study-1',
        status: 'active',
        title: 'Sleep and Mood',
        note: notes
      },
      100
    ),
    batches: [closed, open, upcoming],
    currentBatch: open,
    daysRemaining: 18
  };
}

/** A finding mapped to the closed batch, so nothing is due. */
const CLOSED_FINDING = [
  batchNote('batch-1', '**Improved** sleep', '2026-02-01T10:00:00Z')
];

/**
 * Builds a study with a closed batch (already reported) and a future batch.
 *
 * @returns The study fixture.
 */
function makeUpcomingStudy(): ResearchStudyWithBatches {
  return {
    ...makeStudy(CLOSED_FINDING),
    batches: [
      batch('batch-1', '2026-01-01', '2026-01-31'),
      batch('batch-2', '2026-05-01', '2026-05-31')
    ]
  };
}

describe('TimelineSummary', () => {
  beforeEach(() => {
    mockLocale.current = 'en';
  });

  it('renders four tiles covering participant progress, closed batches, findings and responses', () => {
    render(
      <TimelineSummary
        study={makeStudy(CLOSED_FINDING)}
        today={TODAY}
        participantCount={42}
        responseCount={10}
      />
    );

    const participants = screen.getByTestId('timeline-tile-participants');
    expect(participants).toHaveTextContent('Participants');
    expect(participants).toHaveTextContent('42 of 100 participants');

    const batches = screen.getByTestId('timeline-tile-batches');
    expect(batches).toHaveTextContent('Batches');
    expect(
      within(batches).getByTestId('timeline-tile-batches-value')
    ).toHaveTextContent('1 / 3');

    const findings = screen.getByTestId('timeline-tile-findings');
    expect(findings).toHaveTextContent('Findings');
    expect(
      within(findings).getByTestId('timeline-tile-findings-value')
    ).toHaveTextContent('1 / 3');

    const responses = screen.getByTestId('timeline-tile-responses');
    expect(responses).toHaveTextContent('Responses');
    expect(
      within(responses).getByTestId('timeline-tile-responses-value')
    ).toHaveTextContent('10');
  });

  it('renders a sentence naming the open batch and its closing date', () => {
    render(
      <TimelineSummary
        study={makeStudy(CLOSED_FINDING)}
        today={TODAY}
        participantCount={42}
        responseCount={10}
      />
    );

    expect(screen.getByTestId('timeline-summary-sentence')).toHaveTextContent(
      'Batch 2 of 3 · closes 28 Feb 2026'
    );
  });

  it('renders a sentence naming the next batch and its opening date', () => {
    render(
      <TimelineSummary
        study={makeUpcomingStudy()}
        today={TODAY}
        participantCount={42}
        responseCount={10}
      />
    );

    expect(screen.getByTestId('timeline-summary-sentence')).toHaveTextContent(
      'Batch 2 of 2 · opens 1 May 2026'
    );
  });

  it('accents the findings tile when a closed batch still owes a finding', () => {
    render(
      <TimelineSummary
        study={makeStudy()}
        today={TODAY}
        participantCount={42}
        responseCount={10}
      />
    );

    const findings = screen.getByTestId('timeline-tile-findings');
    expect(findings).toHaveAttribute('data-due', 'true');
    expect(findings.className).toContain('border-destructive');
    expect(screen.getByTestId('timeline-summary-sentence')).toHaveTextContent(
      'Batch 2 of 3 · closes 28 Feb 2026'
    );
  });

  it('renders an alert instead of zero when a count is null', () => {
    render(
      <TimelineSummary
        study={makeStudy()}
        today={TODAY}
        participantCount={null}
        responseCount={null}
      />
    );

    const participants = screen.getByTestId('timeline-tile-participants');
    expect(
      within(participants).getByTestId('timeline-participants-error')
    ).toHaveAttribute('role', 'alert');
    expect(participants).not.toHaveTextContent('0 of 100 participants');

    const responses = screen.getByTestId('timeline-tile-responses');
    expect(
      within(responses).getByTestId('timeline-responses-error')
    ).toHaveAttribute('role', 'alert');
  });
});
