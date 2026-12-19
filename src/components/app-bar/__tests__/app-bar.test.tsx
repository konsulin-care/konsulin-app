import { act, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppBar } from '../app-bar';
import { PageHeading, PageHeadingProvider } from '../page-heading';

vi.mock('next/navigation', () => ({
  usePathname: () => '/records/42',
  useRouter: () => ({ back: vi.fn() })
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
  PageContextCards: () => <div data-testid='page-context-cards' />
}));

function renderWithHeading(ui: React.ReactNode, heading = 'Dashboard') {
  return render(
    <PageHeadingProvider>
      {ui}
      <PageHeading>{heading}</PageHeading>
    </PageHeadingProvider>
  );
}

function morphParts(element: HTMLElement): {
  translateY: number;
  fontSize: number;
  lineHeight: number;
} {
  const translate = /translateY\(([-\d.]+)px\)/.exec(element.style.transform);
  const fontSize = /([\d.]+)px/.exec(element.style.fontSize);
  const lineHeight = /([\d.]+)px/.exec(element.style.lineHeight);
  return {
    translateY: translate === null ? 0 : Number(translate[1]),
    fontSize: fontSize === null ? 0 : Number(fontSize[1]),
    lineHeight: lineHeight === null ? 0 : Number(lineHeight[1])
  };
}

describe('AppBar', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('renders a sticky header mirroring the PageHeading without its own heading', () => {
    renderWithHeading(<AppBar subtitle='Welcome back' />, 'Dashboard');

    const header = screen.getByRole('banner');
    expect(header).toHaveClass(
      'sticky',
      'top-0',
      'z-20',
      'bg-background',
      'px-4',
      'border-b',
      'border-transparent'
    );

    expect(header.querySelector('h1')).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Dashboard' })
    ).toBeInTheDocument();

    const mirror = header.querySelector('[data-app-bar-title]');
    expect(mirror).toHaveAttribute('aria-hidden', 'true');
    expect(mirror).toHaveTextContent('Dashboard');
    expect(mirror).toHaveClass('text-bar-title');
    expect(mirror).not.toHaveClass(
      'text-base',
      'font-semibold',
      'text-lg',
      'font-bold'
    );
  });

  it('renders the collapsed mirror from PageHeading context and one subtitle element', () => {
    renderWithHeading(<AppBar subtitle='Welcome back' />, 'Patient Records');

    const header = screen.getByRole('banner');
    const mirror = header.querySelector('[data-app-bar-title]');
    expect(mirror).toHaveAttribute('aria-hidden', 'true');
    expect(mirror).toHaveTextContent('Patient Records');

    expect(header.querySelector('[data-app-bar-expanded-subtitle]')).toBeNull();

    const subtitles = header.querySelectorAll('[data-app-bar-subtitle]');
    expect(subtitles).toHaveLength(1);
    expect(subtitles[0]).toHaveTextContent('Welcome back');
  });

  it('left aligns the title block with a full width clipping stack', () => {
    renderWithHeading(
      <AppBar subtitle='Laporan Penelitian · 6 batch' />,
      'Konsulin Mental Health Survey'
    );

    const header = screen.getByRole('banner');
    const block = header.querySelector(
      '[data-app-bar-title-block]'
    ) as HTMLElement;
    expect(block).toHaveClass('items-start', 'text-left');
    expect(block).not.toHaveClass('text-center');

    const mirror = header.querySelector('[data-app-bar-title]') as HTMLElement;
    expect(mirror).toHaveClass('max-w-full', 'truncate');

    const subtitle = header.querySelector(
      '[data-app-bar-subtitle]'
    ) as HTMLElement;
    expect(subtitle.parentElement).toHaveClass('w-full', 'overflow-hidden');
  });

  it('morphs the single subtitle from the expanded top state into its compact slot on scroll', () => {
    Object.defineProperty(window, 'scrollY', {
      writable: true,
      configurable: true,
      value: 0
    });
    renderWithHeading(<AppBar subtitle='Halo, Tamu' />, 'Beranda');

    const header = screen.getByRole('banner');
    const subtitle = header.querySelector(
      '[data-app-bar-subtitle]'
    ) as HTMLElement;
    const mirror = header.querySelector('[data-app-bar-title]') as HTMLElement;

    expect(mirror.style.opacity).toBe('0');
    expect(subtitle.style.fontWeight).toBe('600');
    expect(subtitle.getAttribute('style')).toContain('var(--foreground)');

    const atTop = morphParts(subtitle);
    expect(atTop.translateY).toBe(-12);
    expect(atTop.fontSize).toBe(18);
    expect(atTop.lineHeight).toBe(24);

    act(() => {
      window.scrollY = 32;
      window.dispatchEvent(new Event('scroll'));
    });
    const midway = morphParts(subtitle);

    expect(mirror.style.opacity).toBe('0');

    act(() => {
      window.scrollY = 64;
      window.dispatchEvent(new Event('scroll'));
    });
    const collapsed = morphParts(subtitle);

    expect(mirror.style.opacity).toBe('1');
    expect(midway.translateY).toBeGreaterThan(atTop.translateY);
    expect(collapsed.translateY).toBeGreaterThan(midway.translateY);
    expect(midway.fontSize).toBeLessThan(atTop.fontSize);
    expect(collapsed.fontSize).toBeLessThan(midway.fontSize);
    expect(midway.fontSize).toBeGreaterThan(collapsed.fontSize);
    expect(subtitle.style.transform).not.toContain('scale(');

    expect(collapsed.translateY).toBe(0);
    expect(collapsed.fontSize).toBe(12);
    expect(collapsed.lineHeight).toBe(16);
    expect(subtitle.style.fontWeight).toBe('400');

    const collapsedStyle = subtitle.getAttribute('style') ?? '';
    expect(collapsedStyle).toContain('var(--muted-foreground)');
    expect(collapsedStyle).not.toContain('var(--foreground)');
  });

  it('omits the back control when showBack is false', () => {
    renderWithHeading(<AppBar subtitle='Halo, Tamu' showBack={false} />);

    const header = screen.getByRole('banner');
    expect(
      within(header).queryByRole('link', { name: 'Go back' })
    ).not.toBeInTheDocument();
    expect(
      within(header).queryByRole('button', { name: 'Go back' })
    ).not.toBeInTheDocument();
  });

  it('renders one mobile row with inline back control and centered avatar', () => {
    renderWithHeading(<AppBar subtitle='Welcome back' />);

    const header = screen.getByRole('banner');
    const row = header.querySelector('[data-app-bar-row]');
    expect(row).toHaveClass('flex', 'h-14', 'items-center');

    const back = within(row as HTMLElement).getByRole('link', {
      name: 'Go back'
    });
    expect(back).toHaveAttribute('href', '/');
    expect(back).toHaveClass('md:hidden', 'size-11');

    const avatar = screen.getByTestId('auth-area');
    expect(avatar.parentElement).toHaveClass('md:hidden');
    expect(row?.contains(avatar)).toBe(true);
    expect(
      header.querySelector('[data-app-bar-trail-row]')
    ).not.toBeInTheDocument();
  });

  it('renders the breadcrumb trail row while hiding back control and avatar from md', () => {
    renderWithHeading(
      <AppBar
        subtitle='Detail'
        parents={[
          { label: 'Home', href: '/' },
          { label: 'Records', href: '/records' }
        ]}
      />,
      'Detail'
    );

    const header = screen.getByRole('banner');
    expect(header).toHaveAttribute('data-app-bar-parents');

    const trailRow = header.querySelector('[data-app-bar-trail-row]');
    expect(trailRow).toHaveClass('hidden', 'md:flex');

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveTextContent('Home');
    expect(links[1]).toHaveTextContent('Records');

    const back = within(header).getByRole('link', {
      name: 'Back to Records'
    });
    expect(back).toHaveAttribute('href', '/records');
    expect(back).toHaveClass('md:hidden');

    const avatar = screen.getByTestId('auth-area');
    expect(avatar.parentElement).toHaveClass('md:hidden');
  });

  it('renders no trail or parent marker without parents', () => {
    renderWithHeading(<AppBar />);

    const header = screen.getByRole('banner');
    expect(header).not.toHaveAttribute('data-app-bar-parents');
    expect(
      screen.queryByRole('navigation', { name: 'Breadcrumb' })
    ).not.toBeInTheDocument();
  });

  it('renders PageContextCards after the header when there are no parents', () => {
    renderWithHeading(<AppBar />);

    const header = screen.getByRole('banner');
    const cards = screen.getByTestId('page-context-cards');
    expect(cards).toBeInTheDocument();
    expect(header.contains(cards)).toBe(false);
  });

  it('omits PageContextCards when parents are given', () => {
    renderWithHeading(<AppBar parents={[{ label: 'Home', href: '/' }]} />);

    expect(screen.queryByTestId('page-context-cards')).not.toBeInTheDocument();
  });
});
