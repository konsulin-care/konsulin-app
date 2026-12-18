import { render, screen } from '@testing-library/react';
import type { Questionnaire } from 'fhir/r4';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

import { FhirExtensionUrls } from '@/utils/fhir/extensions';
import AssessmentAboutPanel from '../assessment-about-panel';

const DURATION_URL = FhirExtensionUrls.questionnaireEstimatedDuration;

function createQuestionnaire(
  overrides?: Partial<Questionnaire>
): Questionnaire {
  return {
    resourceType: 'Questionnaire',
    id: 'phq-9',
    title: 'PHQ-9',
    status: 'active',
    ...overrides
  };
}

describe('AssessmentAboutPanel', () => {
  it('renders the panel container', () => {
    render(
      <AssessmentAboutPanel
        questionnaire={createQuestionnaire()}
        isGuest={false}
      />
    );
    const panel = screen.getByTestId('assessment-about-panel');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveClass('hidden', 'lg:flex');
    expect(panel).not.toHaveClass('flex');
    expect(panel).toHaveClass('bg-card', 'border', 'p-4', 'flex-col', 'gap-3');
  });

  it('shows the description when present', () => {
    render(
      <AssessmentAboutPanel
        questionnaire={createQuestionnaire({ description: 'Screening tool' })}
        isGuest={false}
      />
    );
    expect(screen.getByText('Screening tool')).toBeInTheDocument();
  });

  it('shows the question count excluding group, display and readOnly items', () => {
    render(
      <AssessmentAboutPanel
        questionnaire={createQuestionnaire({
          item: [
            { linkId: 'q1', type: 'boolean' },
            {
              linkId: 'group1',
              type: 'group',
              item: [
                { linkId: 'q2', type: 'integer' },
                { linkId: 'score', type: 'decimal', readOnly: true }
              ]
            },
            { linkId: 'note', type: 'display' },
            { linkId: 'q3', type: 'choice' },
            { linkId: 'q4', type: 'string', readOnly: true }
          ]
        })}
        isGuest={false}
      />
    );
    expect(screen.getByText('3 questions')).toBeInTheDocument();
  });

  it('shows the estimated minutes only when the questionnaire carries a duration', () => {
    const { unmount } = render(
      <AssessmentAboutPanel
        questionnaire={createQuestionnaire({
          extension: [
            {
              url: DURATION_URL,
              valueDuration: { value: 15, unit: 'min' }
            }
          ]
        })}
        isGuest={false}
      />
    );
    expect(screen.getByText('About 15 min')).toBeInTheDocument();
    unmount();

    render(
      <AssessmentAboutPanel
        questionnaire={createQuestionnaire()}
        isGuest={false}
      />
    );
    expect(screen.queryByText(/About \d+ min/)).not.toBeInTheDocument();
  });

  it('shows the guest note only when isGuest is true', () => {
    const { unmount } = render(
      <AssessmentAboutPanel
        questionnaire={createQuestionnaire()}
        isGuest={true}
      />
    );
    expect(
      screen.getByText(
        "You're answering as a guest. Save your report afterwards to keep your results."
      )
    ).toBeInTheDocument();
    unmount();

    render(
      <AssessmentAboutPanel
        questionnaire={createQuestionnaire()}
        isGuest={false}
      />
    );
    expect(
      screen.queryByText(/You're answering as a guest/)
    ).not.toBeInTheDocument();
  });
});
