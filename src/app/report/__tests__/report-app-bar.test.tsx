import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportAppBar } from '../report-app-bar';

const mockBack = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/report',
  useRouter: () => ({ back: mockBack })
}));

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

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({
    isLoading: false,
    state: { isAuthenticated: false, userInfo: {} }
  })
}));

vi.mock('@/components/page-header-sections', () => ({
  AuthArea: () => <div data-testid='auth-area' />
}));

vi.mock('@/components/page-context-cards', () => ({
  PageContextCards: () => null
}));

describe('ReportAppBar', () => {
  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem('konsulin_route_history_marker', '/assessments');
  });

  it('links back to the study even when an in-app history marker exists', () => {
    render(
      <ReportAppBar studyId='research' studyTitle='Survey' batchCount={2} />
    );

    const back = screen.getByRole('link', {
      name: 'Back to Survey'
    });
    expect(back).toHaveAttribute('href', '/study?id=research');
    expect(
      screen.queryByRole('button', { name: 'Go back' })
    ).not.toBeInTheDocument();
  });

  it('falls back to the studies list when there is no study id', () => {
    render(<ReportAppBar studyId={null} batchCount={0} />);

    const back = screen.getByRole('link', { name: 'Back to Browse studies' });
    expect(back).toHaveAttribute('href', '/studies');
  });
});
