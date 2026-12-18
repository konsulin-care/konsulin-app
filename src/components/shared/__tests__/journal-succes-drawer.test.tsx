import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPush = vi.fn();

const { mockLocale } = vi.hoisted(() => ({
  mockLocale: { current: 'en' }
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const base = createUseTranslationsMock();
  const idTranslations: Record<string, string> = {
    'journal.success_title': 'Tetap Termotivasi Hari Ini!',
    'journal.success_description':
      'Menulis jurnal adalah langkah penting untuk memahami diri sendiri dan menjaga kesehatan mental Anda.',
    'journal.back': 'Kembali'
  };
  return {
    useTranslations: vi.fn((namespace?: string) => {
      if (mockLocale.current === 'id') {
        return (key: string) => idTranslations[key] ?? key;
      }
      return base(namespace);
    })
  };
});

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({ push: mockPush }))
}));

vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ children, open }: { children: React.ReactNode; open: boolean }) =>
    open ? <div data-testid='mock-drawer'>{children}</div> : null,
  DrawerContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DrawerDescription: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DrawerFooter: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DrawerHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DrawerTitle: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  )
}));

vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt='' {...props} />
  )
}));

import JournalSuccessDrawer from '../journal-succes-drawer';

describe('JournalSuccessDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLocale.current = 'en';
  });

  it('renders when isOpen is true', () => {
    render(<JournalSuccessDrawer isOpen onClose={vi.fn()} />);
    expect(screen.getByTestId('mock-drawer')).toBeInTheDocument();
  });

  it('does not render when isOpen is false', () => {
    render(<JournalSuccessDrawer isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByTestId('mock-drawer')).toBeNull();
  });

  it('navigates to viewRoute when provided and Back is clicked', () => {
    render(
      <JournalSuccessDrawer
        isOpen
        onClose={vi.fn()}
        viewRoute='/record?view=Observation/obs-123'
      />
    );

    fireEvent.click(screen.getByText('Back'));
    expect(mockPush).toHaveBeenCalledWith('/record?view=Observation/obs-123');
  });

  it('navigates to /record when no viewRoute is provided and Back is clicked', () => {
    render(<JournalSuccessDrawer isOpen onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('Back'));
    expect(mockPush).toHaveBeenCalledWith('/record');
  });

  it('renders the localized copy under id', () => {
    mockLocale.current = 'id';
    render(<JournalSuccessDrawer isOpen onClose={vi.fn()} />);

    expect(screen.getByText('Tetap Termotivasi Hari Ini!')).toBeInTheDocument();
    expect(
      screen.getByText(/menulis jurnal adalah langkah penting/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Kembali'));
    expect(mockPush).toHaveBeenCalledWith('/record');
  });

  it('styles the title with text-card-title instead of text-2xl and font-bold', () => {
    render(<JournalSuccessDrawer isOpen onClose={vi.fn()} />);

    const title = screen.getByText('Stay Motivated Today!');
    expect(title).toHaveClass('text-card-title');
    expect(title.className).not.toContain('text-2xl');
    expect(title.className).not.toContain('font-bold');
  });
});
