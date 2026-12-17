import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const factory = createUseTranslationsMock();
  const cache = new Map<string, ReturnType<typeof factory>>();
  return {
    useTranslations: (namespace?: string) => {
      const key = namespace ?? '';
      const cached = cache.get(key);
      if (cached) return cached;
      const translator = factory(namespace);
      cache.set(key, translator);
      return translator;
    }
  };
});

import { useUnsavedChangesGuard } from '../useUnsavedChangesGuard';

function appendAnchor(href: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.setAttribute('href', href);
  const child = document.createElement('span');
  anchor.appendChild(child);
  document.body.appendChild(anchor);
  return anchor;
}

function clickAnchor(href: string): MouseEvent {
  const anchor = appendAnchor(href);
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true
  });
  (anchor.firstElementChild as Element).dispatchEvent(event);
  anchor.remove();
  return event;
}

describe('useUnsavedChangesGuard', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/research/edit/1?page=title');
    document.body.innerHTML = '';
  });

  it('prompts and cancels in-app navigation to another pathname when declined', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useUnsavedChangesGuard(true));

    const event = clickAnchor('/research/edit/2');

    expect(confirmSpy).toHaveBeenCalledWith(
      'You have unsaved changes. Leave this page?'
    );
    expect(event.defaultPrevented).toBe(true);
    confirmSpy.mockRestore();
  });

  it('prevents beforeunload while dirty and stops once clean', () => {
    const { rerender } = renderHook(
      ({ dirty }: { dirty: boolean }) => useUnsavedChangesGuard(dirty),
      { initialProps: { dirty: true } }
    );

    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    rerender({ dirty: false });

    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    const clickEvent = clickAnchor('/research/edit/2');
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(clickEvent.defaultPrevented).toBe(false);
    confirmSpy.mockRestore();
  });

  it('does not prompt for same-pathname links with different query params', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useUnsavedChangesGuard(true));

    const event = clickAnchor('/research/edit/1?page=parties');

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    confirmSpy.mockRestore();
  });
});
