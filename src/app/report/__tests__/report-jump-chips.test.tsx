import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

import { ReportJumpChips } from '../report-jump-chips';

const ITEMS = [
  { questionnaireId: 'phq-9', title: 'PHQ-9' },
  { questionnaireId: 'who-5', title: 'WHO-5' }
];

describe('ReportJumpChips', () => {
  it('renders one chip per questionnaire linking to its result card', () => {
    render(<ReportJumpChips items={ITEMS} />);

    const nav = screen.getByTestId('report-jump-chips');
    expect(nav).toHaveAttribute('aria-label');

    const links = nav.querySelectorAll('a');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '#result-phq-9');
    expect(links[0]).toHaveTextContent('PHQ-9');
    expect(links[1]).toHaveAttribute('href', '#result-who-5');
    expect(links[1]).toHaveTextContent('WHO-5');
    for (const link of links) {
      expect(link.className).toContain('w-fit');
      expect(link.className).toContain('rounded-full');
      expect(link.className).toContain('font-semibold');
    }
  });

  it('renders nothing for a single item', () => {
    const { container } = render(<ReportJumpChips items={[ITEMS[0]]} />);

    expect(screen.queryByTestId('report-jump-chips')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });
});
