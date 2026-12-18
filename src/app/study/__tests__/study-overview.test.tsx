import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StudyOverview from '../study-overview';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('StudyOverview', () => {
  it('renders group and lead, title, question and description, omitting missing', () => {
    const { rerender } = render(
      <StudyOverview
        group='Lab'
        lead='Dr A'
        title='Sleep'
        headingLevel='h1'
        question='Why?'
        description='Desc'
      />
    );
    expect(screen.getByText('Lab · led by Dr A')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sleep');
    expect(screen.getAllByRole('heading', { name: 'Sleep' })).toHaveLength(1);
    expect(screen.getByText('Why?')).toBeTruthy();
    expect(screen.getByText('Desc')).toBeTruthy();
    rerender(<StudyOverview title='Sleep' />);
    expect(screen.queryByText('Why?')).toBeNull();
    expect(screen.queryByText(/led by/)).toBeNull();
  });

  it('keeps the title as a level 3 heading in preview mode', () => {
    render(<StudyOverview title='Draft title' headingLevel='h3' />);
    const heading = screen.getByRole('heading', {
      level: 3,
      name: 'Draft title'
    });
    expect(heading).toBeTruthy();
    expect(heading.className).toContain('text-section-title');
    expect(heading.className).not.toContain('text-2xl');
    expect(heading.className).not.toContain('font-extrabold');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('each fact chip hides when its value is unknown', () => {
    const { rerender } = render(<StudyOverview minutes={5} />);
    expect(screen.getByText('About 5 minutes')).toBeTruthy();
    expect(screen.queryByText('Kind of study')).toBeNull();
    expect(screen.queryByText('One-time study')).toBeNull();
    rerender(<StudyOverview kind={{ kind: 'one-time' }} />);
    expect(screen.getByText('One-time study')).toBeTruthy();
    expect(screen.queryByText('Time needed')).toBeNull();
    expect(screen.queryByText('About 5 minutes')).toBeNull();
  });

  it('questionnaire done marks show only when the viewer has joined', () => {
    const qs = [{ id: 'q', title: 'PHQ', done: true }];
    const { container, rerender } = render(
      <StudyOverview questionnaires={qs} />
    );
    expect(container.textContent).not.toContain('✓');
    rerender(<StudyOverview questionnaires={qs} joined />);
    expect(container.textContent).toContain('✓');
  });

  it('renders the research question as a plain subtitle without the label', () => {
    render(<StudyOverview question='Why?' />);
    expect(screen.getByText('Why?')).toBeTruthy();
    expect(screen.queryByText('Research question')).toBeNull();
    expect(screen.queryByText('This study asks')).toBeNull();
  });

  it('renders extra questions and collapses the overflow', () => {
    const { rerender } = render(
      <StudyOverview question='Why?' extraQuestions={['How?', 'When?']} />
    );
    expect(screen.getByText('This study asks')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    rerender(
      <StudyOverview
        question='Why?'
        extraQuestions={['How?', 'When?', 'Who?', 'Where?']}
      />
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('Who?')).toBeNull();
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText('Who?')).toBeTruthy();
  });

  it('ignores blank question values', () => {
    render(<StudyOverview question='Why?' extraQuestions={['', '   ']} />);
    expect(screen.queryByText('This study asks')).toBeNull();
  });

  it('lists questionnaires in order with per-item minutes', () => {
    const qs = [
      { id: 'q1', title: 'PHQ', minutes: 3 },
      { id: 'q2', title: 'GAD' }
    ];
    const { container } = render(<StudyOverview questionnaires={qs} />);
    const list = container.querySelector('ol');
    expect(list?.tagName).toBe('OL');
    expect(list?.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByText('3 min')).toBeTruthy();
  });

  it('clamps a long description and toggles it with read more', () => {
    const long = `${'a'.repeat(201)}`;
    const { container } = render(<StudyOverview description={long} />);
    expect(container.querySelector('.line-clamp-3')?.textContent).toBe(long);
    const button = screen.getByRole('button');
    expect(button.textContent).toBe('Read more');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(screen.getByRole('button').textContent).toBe('Show less');
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe(
      'true'
    );
    expect(container.querySelector('.line-clamp-3')).toBeNull();
  });

  it('renders a short description in full without a toggle', () => {
    const short = `${'a'.repeat(200)}`;
    const { container } = render(<StudyOverview description={short} />);
    expect(screen.getByText(short)).toBeTruthy();
    expect(container.querySelector('.line-clamp-3')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders each get-back item as a benefit card with its copy', () => {
    render(<StudyOverview getBack={['personal', 'findings']} />);
    expect(screen.getByRole('heading', { name: 'Why take part' })).toBeTruthy();
    expect(screen.getByText('See your results right away')).toBeTruthy();
    expect(
      screen.getByText('Your score appears as soon as you finish.')
    ).toBeTruthy();
    expect(screen.getByText('Learn what was found')).toBeTruthy();
    expect(
      screen.getByText('Researchers share the findings in plain language.')
    ).toBeTruthy();
    expect(screen.queryByText('What you get back')).toBeNull();
  });

  it('shows the batch label once as a chip and keeps the plain answer heading', () => {
    const qs = [{ id: 'q1', title: 'PHQ' }];
    const { rerender } = render(
      <StudyOverview questionnaires={qs} minutes={5} />
    );
    expect(screen.getByText('About 5 minutes')).toBeTruthy();
    expect(screen.getAllByRole('list')[0].textContent).toContain(
      'questionnaire'
    );
    expect(screen.getByText('What you will answer')).toBeTruthy();
    rerender(
      <StudyOverview
        questionnaires={qs}
        minutes={5}
        batchLabel='Batch 1 of 2'
      />
    );
    expect(screen.getAllByText('Batch 1 of 2')).toHaveLength(1);
    expect(screen.getByText('What you will answer')).toBeTruthy();
    expect(
      screen.queryByText('What you will answer · Batch 1 of 2')
    ).toBeNull();
  });
});
