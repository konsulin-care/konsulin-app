import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OfflineQueuedNotice from '../offline-queued-notice';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  )
}));

describe('OfflineQueuedNotice', () => {
  it('renders the queued title and description', () => {
    render(<OfflineQueuedNotice />);

    expect(screen.getByText('Saved on this device')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Your submission was saved on this device, sent when you are back online.'
      )
    ).toBeInTheDocument();
  });

  it('styles the heading with text-card-title instead of text-2xl and font-bold', () => {
    render(<OfflineQueuedNotice />);

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveClass('text-card-title');
    expect(heading.className).not.toContain('text-2xl');
    expect(heading.className).not.toContain('font-bold');
  });
});
