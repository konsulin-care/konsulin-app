import type { StudyProfileViewModel } from '@/app/study/study-profile-view';
import StudyProfileView from '@/app/study/study-profile-view';
import { formatBatchDate } from '@/utils/format-batch-date';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

/** Full participant profile with two batches. */
const PROFILE: StudyProfileViewModel = {
  title: 'Sleep and mood',
  question: 'Does sleep change mood?',
  description: 'A short study about sleep.',
  group: 'Klinik Sehat Jiwa',
  lead: 'Dr. Sari',
  minutes: 10,
  kind: { kind: 'repeated', index: 1, total: 2 },
  answerBatch: { index: 1, total: 2 },
  whoCanJoin: 'Adults 18+',
  batches: [
    { start: '2026-01-01', end: '2026-01-31' },
    { start: '2026-02-01', end: '2026-02-28' }
  ],
  questionnaires: [
    { id: 'phq2', title: 'PHQ-2' },
    { id: 'gad2', title: 'GAD-2' }
  ],
  getBack: ['personal', 'findings'],
  collaborators: ['Beta Org'],
  ethics: 'approved',
  ethicsReference: 'REC-42',
  contactEmail: 'team@example.org'
};

describe('StudyProfileView', () => {
  it('renders study fields, schedule rows, answers, get-back and run-by facts', () => {
    render(
      <StudyProfileView
        profile={PROFILE}
        mode='participant'
        headingLevel='h1'
        joined
      />
    );

    expect(
      screen.getAllByRole('heading', { level: 1, name: 'Sleep and mood' })
    ).toHaveLength(1);
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Sleep and mood' })
    ).toBeNull();
    expect(screen.getByText('Does sleep change mood?')).toBeInTheDocument();
    expect(screen.getByText('A short study about sleep.')).toBeInTheDocument();
    expect(screen.getByText('About 10 minutes')).toBeInTheDocument();
    expect(screen.getByText('Adults 18+')).toBeInTheDocument();
    expect(screen.getByText('Batch 1 of 2')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'What you will answer' })
    ).toBeInTheDocument();

    const first = screen.getByTestId('schedule-row-0');
    expect(first).toHaveTextContent(formatBatchDate('2026-01-01', 'id'));
    expect(first).toHaveTextContent(formatBatchDate('2026-01-31', 'id'));
    const second = screen.getByTestId('schedule-row-1');
    expect(second).toHaveTextContent(formatBatchDate('2026-02-01', 'id'));
    expect(second).toHaveTextContent(formatBatchDate('2026-02-28', 'id'));

    expect(screen.getByText('PHQ-2')).toBeInTheDocument();
    expect(screen.getByText('GAD-2')).toBeInTheDocument();
    expect(screen.getByText('See your results right away')).toBeInTheDocument();
    expect(
      screen.getByText('Your score appears as soon as you finish.')
    ).toBeInTheDocument();
    expect(screen.getByText('Learn what was found')).toBeInTheDocument();
    expect(
      screen.getByText('Researchers share the findings in plain language.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Why take part' })
    ).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { name: 'Who runs this study' })
    ).toBeInTheDocument();
    expect(screen.getByText('Klinik Sehat Jiwa')).toBeInTheDocument();
    expect(screen.getByText('Dr. Sari')).toBeInTheDocument();
    expect(screen.getByText('Beta Org')).toBeInTheDocument();
    expect(
      screen.getByText('Approved by an ethics committee · REC-42')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Contact the researcher' })
    ).toHaveAttribute('href', 'mailto:team@example.org');
    expect(screen.getByText('team@example.org')).toBeInTheDocument();
  });

  it('preview mode shows placeholders and repeated rounds, participant mode omits empty fields', () => {
    const empty: StudyProfileViewModel = {
      ...PROFILE,
      title: '',
      question: '   ',
      batches: [
        { start: '2026-01-01', end: '2026-01-31' },
        { start: '2026-02-01', end: '2026-02-28' },
        { start: '2026-03-01', end: '2026-03-31' }
      ]
    };
    const { container, rerender } = render(
      <StudyProfileView profile={empty} mode='preview' />
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'Your study title' })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Your research question appears here.')
    ).toBeInTheDocument();
    expect(screen.getByText('Repeated, 3 rounds')).toBeInTheDocument();

    rerender(<StudyProfileView profile={empty} mode='participant' />);
    expect(screen.queryByText('Your study title')).toBeNull();
    expect(
      screen.queryByText('Your research question appears here.')
    ).toBeNull();
    expect(screen.queryByText('Repeated, 3 rounds')).toBeNull();
    expect(container.textContent).not.toContain('Repeated');
  });

  it('renders the extra questions after the first question in participant mode', () => {
    const withExtras: StudyProfileViewModel = {
      ...PROFILE,
      extraQuestions: ['How long does the effect last?', 'Do naps help?']
    };

    render(<StudyProfileView profile={withExtras} mode='participant' />);

    const first = screen.getByText('Does sleep change mood?');
    const second = screen.getByText('How long does the effect last?');
    const third = screen.getByText('Do naps help?');
    expect(first).toBeInTheDocument();
    expect(
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      second.compareDocumentPosition(third) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('renders the aside slot after the run-by block', () => {
    render(
      <StudyProfileView
        profile={PROFILE}
        mode='participant'
        aside={<div data-testid='aside'>Extra</div>}
      />
    );
    const aside = screen.getByTestId('aside');
    const heading = screen.getByRole('heading', {
      name: 'Who runs this study'
    });
    expect(
      heading.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('uses container-query column classes and no viewport grid classes', () => {
    const { container } = render(
      <StudyProfileView profile={PROFILE} mode='participant' />
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('@container');

    const grid = root.firstElementChild as HTMLElement;
    expect(grid.className).toContain('@3xl:grid-cols-3');

    const html = container.innerHTML;
    expect(html).not.toMatch(/\blg:grid/);
    expect(html).not.toMatch(/\blg:col-/);
  });
});
