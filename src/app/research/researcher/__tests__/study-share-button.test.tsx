import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudyShareButton from '../study-share-button';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn() }
}));

/**
 * Installs a `window.matchMedia` stub whose only matching query is the
 * coarse-pointer one, so `useMediaQuery('(pointer: coarse)')` reports `true`.
 *
 * @returns The installed matchMedia mock.
 */
function stubCoarsePointer() {
  const matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === '(pointer: coarse)',
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }));
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: matchMedia
  });
  return matchMedia;
}

/**
 * Installs a `window.matchMedia` stub that matches no media query, so the
 * component falls back to copying the link.
 */
function stubFinePointer() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  });
}

describe('StudyShareButton', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL('https://konsulin.care/research')
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('opens the native share sheet on coarse-pointer devices', async () => {
    stubCoarsePointer();
    const shareMock = vi.fn(() => Promise.resolve());
    const clipboardMock = vi.fn(() => Promise.resolve());
    Object.assign(navigator, {
      share: shareMock,
      clipboard: { writeText: clipboardMock }
    });

    render(
      <StudyShareButton studyId='study-1' title='Sleep' variant='footer' />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tap to share' }));

    await waitFor(() => {
      expect(shareMock).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://konsulin.care/study?id=study-1'
        })
      );
    });
    expect(clipboardMock).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('copies the study link and shows the Link copied toast otherwise', async () => {
    stubFinePointer();
    const clipboardMock = vi.fn(() => Promise.resolve());
    Object.assign(navigator, {
      share: undefined,
      clipboard: { writeText: clipboardMock }
    });

    render(
      <StudyShareButton studyId='study-1' title='Sleep' variant='footer' />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Click to share' }));

    await waitFor(() => {
      expect(clipboardMock).toHaveBeenCalledWith(
        "I'm taking part in Sleep on Konsulin. Join me:\nhttps://konsulin.care/study?id=study-1"
      );
    });
    expect(toast.success).toHaveBeenCalledWith('Link copied.');
  });

  it('renders the footer as a full-width plain button with a top divider', () => {
    stubFinePointer();

    render(
      <StudyShareButton studyId='study-1' title='Sleep' variant='footer' />
    );

    const button = screen.getByRole('button', { name: 'Click to share' });
    expect(button).toHaveClass(
      'border-t',
      'text-charcoal-600',
      'h-12',
      'w-[calc(100%+2rem)]'
    );
    expect(button.className).not.toMatch(/bg-paper|bg-background/);
  });

  it('does not bubble the footer click to the surrounding card link', async () => {
    stubFinePointer();
    const clipboardMock = vi.fn(() => Promise.resolve());
    Object.assign(navigator, {
      share: undefined,
      clipboard: { writeText: clipboardMock }
    });
    const parentClick = vi.fn();

    render(
      <div onClick={parentClick}>
        <StudyShareButton studyId='study-1' title='Sleep' variant='footer' />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Click to share' }));

    await waitFor(() => {
      expect(clipboardMock).toHaveBeenCalled();
    });
    expect(parentClick).not.toHaveBeenCalled();
  });

  it('renders the icon variant with its accessible label and a 44px target', () => {
    stubFinePointer();

    render(<StudyShareButton studyId='study-1' variant='icon' />);

    const button = screen.getByRole('button', { name: 'Share study link' });
    expect(button).toHaveClass('min-h-11', 'min-w-11');
  });

  it('copies a link carrying the recruitment organization id', async () => {
    stubFinePointer();
    const clipboardMock = vi.fn(() => Promise.resolve());
    Object.assign(navigator, {
      share: undefined,
      clipboard: { writeText: clipboardMock }
    });

    render(
      <StudyShareButton
        studyId='study-1'
        title='Sleep'
        recruitmentOrganizationId='org-1'
        variant='footer'
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Click to share' }));

    await waitFor(() => {
      expect(clipboardMock).toHaveBeenCalledWith(
        "I'm taking part in Sleep on Konsulin. Join me:\nhttps://konsulin.care/study?id=study-1&org=org-1"
      );
    });
    expect(toast.success).toHaveBeenCalledWith('Link copied.');
  });
});
