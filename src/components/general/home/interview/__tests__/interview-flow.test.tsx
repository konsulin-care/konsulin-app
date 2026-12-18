import { searchChiefComplaints } from '@/utils/recommendation-interview';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InterviewFlow } from '../interview-flow';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const MOOD_COMPLAINT = searchChiefComplaints('low mood')[0];

describe('InterviewFlow headings', () => {
  it('styles the first step heading with text-section-title', () => {
    render(
      <InterviewFlow open complaint={MOOD_COMPLAINT} onComplete={vi.fn()} />
    );

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveClass('text-section-title');
    expect(heading).not.toHaveClass('text-[16px]');
    expect(heading).not.toHaveClass('font-bold');
  });

  it('styles the red-flag step heading with text-section-title', () => {
    render(
      <InterviewFlow open complaint={MOOD_COMPLAINT} onComplete={vi.fn()} />
    );
    fireEvent.click(screen.getByText(MOOD_COMPLAINT.options[0].label));

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveClass('text-section-title');
    expect(heading).not.toHaveClass('text-[16px]');
    expect(heading).not.toHaveClass('font-bold');
  });
});
