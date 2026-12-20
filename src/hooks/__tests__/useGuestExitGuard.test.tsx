import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush })
}));

import { useGuestExitGuard } from '../useGuestExitGuard';

const REPORT_URL = '/report?id=s1';
const FUTURE = 60_000;

/** Unprevented beforeunload event, dispatched on the window. */
function fireBeforeUnload(): Event {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

/** Appends an anchor with the given attributes and returns its child. */
function appendAnchor(
  href: string,
  attributes: Record<string, string> = {}
): Element {
  const anchor = document.createElement('a');
  anchor.setAttribute('href', href);
  Object.entries(attributes).forEach(([name, value]) => {
    anchor.setAttribute(name, value);
  });
  const child = document.createElement('span');
  anchor.appendChild(child);
  document.body.appendChild(anchor);
  return child;
}

/** Dispatches a click on an anchor's child element. */
function clickAnchor(
  href: string,
  attributes: Record<string, string> = {},
  eventInit: MouseEventInit = {}
): MouseEvent {
  const child = appendAnchor(href, attributes);
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    ...eventInit
  });
  child.dispatchEvent(event);
  return event;
}

describe('useGuestExitGuard', () => {
  beforeEach(() => {
    mockPush.mockReset();
    window.history.replaceState({}, '', REPORT_URL);
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents beforeunload while enabled and the deadline is unexpired', () => {
    renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() + FUTURE })
    );

    expect(fireBeforeUnload().defaultPrevented).toBe(true);
  });

  it('releases beforeunload once the deadline has passed', () => {
    renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() - 1000 })
    );

    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });

  it('releases beforeunload when the save action disarms the guard', () => {
    const { result } = renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() + FUTURE })
    );

    act(() => result.current.disarm());

    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });

  it('releases beforeunload after two stay decisions', () => {
    const { result } = renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() + FUTURE })
    );

    act(() => result.current.handleStay());
    expect(fireBeforeUnload().defaultPrevented).toBe(true);

    act(() => result.current.handleStay());
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });

  it('stays silent for an authenticated visitor', () => {
    renderHook(() =>
      useGuestExitGuard({ enabled: false, deadline: Date.now() + FUTURE })
    );

    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });

  it('cancels an internal anchor click and opens the surface', () => {
    const { result } = renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() + FUTURE })
    );

    let prevented = false;
    act(() => {
      prevented = clickAnchor('/study?id=s1').defaultPrevented;
    });

    expect(prevented).toBe(true);
    expect(result.current.open).toBe(true);
  });

  it('opens the surface only once per mount', () => {
    const { result } = renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() + FUTURE })
    );

    act(() => {
      clickAnchor('/study?id=s1');
    });
    act(() => result.current.handleStay());
    expect(result.current.open).toBe(false);

    const second = clickAnchor('/studies');

    expect(second.defaultPrevented).toBe(false);
    expect(result.current.open).toBe(false);
  });

  it.each([
    ['modified click', '/study?id=s1', {}, { ctrlKey: true }],
    ['new-tab target', '/study?id=s1', { target: '_blank' }, {}],
    ['download link', '/study?id=s1', { download: '' }, {}],
    ['hash-only link', '#results', {}, {}],
    ['cross-origin link', 'https://example.com/study?id=s1', {}, {}]
  ])('lets a %s pass through unblocked', (_label, href, attributes, init) => {
    const { result } = renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() + FUTURE })
    );

    const event = clickAnchor(href, attributes, init);

    expect(event.defaultPrevented).toBe(false);
    expect(result.current.open).toBe(false);
  });

  it('re-pushes the sentinel history state and opens on back navigation', () => {
    window.history.replaceState({ __NA: 'router-marker' }, '', REPORT_URL);
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const { result } = renderHook(() =>
      useGuestExitGuard({ enabled: true, deadline: Date.now() + FUTURE })
    );

    expect(pushSpy).toHaveBeenCalledWith(
      { __NA: 'router-marker', guestGuard: true },
      '',
      window.location.href
    );
    pushSpy.mockClear();

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(pushSpy).toHaveBeenCalledWith(
      expect.objectContaining({ __NA: 'router-marker', guestGuard: true }),
      '',
      window.location.href
    );
    expect(result.current.open).toBe(true);
  });
});
