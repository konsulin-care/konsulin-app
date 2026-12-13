import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StudyQuestions from '../study-questions';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('StudyQuestions', () => {
  it('renders a single question as a plain subtitle without the label', () => {
    render(<StudyQuestions questions={['Why sleep?']} />);
    expect(screen.getByText('Why sleep?')).toBeTruthy();
    expect(screen.queryByText('This study asks')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('renders the questions label and a numbered list for two or three', () => {
    const { rerender } = render(
      <StudyQuestions questions={['First?', 'Second?']} />
    );
    expect(screen.getByText('This study asks')).toBeTruthy();
    const list = screen.getByRole('list');
    expect(list.tagName).toBe('OL');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    rerender(<StudyQuestions questions={['First?', 'Second?', 'Third?']} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('shows the first two of four or more and a toggle revealing the rest', () => {
    const questions = ['First?', 'Second?', 'Third?', 'Fourth?'];
    const { container } = render(<StudyQuestions questions={questions} />);
    expect(screen.getByText('First?')).toBeTruthy();
    expect(screen.getByText('Second?')).toBeTruthy();
    expect(screen.queryByText('Third?')).toBeNull();
    const toggle = screen.getByRole('button');
    expect(toggle.textContent).toContain('more question');
    fireEvent.click(toggle);
    expect(screen.getByText('Third?')).toBeTruthy();
    expect(screen.getByText('Fourth?')).toBeTruthy();
    const content = container.querySelector(
      'div[data-state="open"].overflow-hidden'
    );
    expect(content?.className).toContain('animate-accordion-down');
    expect(content?.className).toContain('motion-reduce:animate-none');
  });
});
