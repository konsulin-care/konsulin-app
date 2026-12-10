import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInView } from '../useInView';

type EntriesCallback = (entries: IntersectionObserverEntry[]) => void;

const { observers, resetObservers } = vi.hoisted(() => {
  const list: Array<{
    callback: (entries: IntersectionObserverEntry[]) => void;
    observe: ReturnType<typeof vi.fn>;
  }> = [];
  return {
    observers: list,
    resetObservers: () => {
      list.length = 0;
    }
  };
});

/**
 * Installs a controllable IntersectionObserver stub.
 *
 * @param visibleOnObserve - Whether observing reports an intersecting entry.
 */
function stubIntersectionObserver(visibleOnObserve: boolean): void {
  class MockIntersectionObserver {
    observe: ReturnType<typeof vi.fn>;
    unobserve = vi.fn();
    disconnect = vi.fn();
    constructor(callback: EntriesCallback) {
      this.observe = vi.fn((target: Element) => {
        if (visibleOnObserve) {
          callback([
            { isIntersecting: true, target } as IntersectionObserverEntry
          ]);
        }
      });
      observers.push({ callback, observe: this.observe });
    }
  }

  vi.stubGlobal(
    'IntersectionObserver',
    MockIntersectionObserver as unknown as typeof IntersectionObserver
  );
}

/** Delivers one intersection entry to every registered observer. */
function reportIntersection(isIntersecting: boolean): void {
  for (const observer of observers) {
    observer.callback([{ isIntersecting } as IntersectionObserverEntry]);
  }
}

beforeEach(() => {
  resetObservers();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useInView', () => {
  it('reports not visible before an intersection entry arrives and visible afterwards', () => {
    stubIntersectionObserver(false);
    const element = document.createElement('div');
    const { result } = renderHook(() => useInView<HTMLElement>());

    act(() => {
      result.current.ref(element);
    });
    expect(result.current.isInView).toBe(false);

    act(() => {
      reportIntersection(true);
    });
    expect(result.current.isInView).toBe(true);
  });

  it('observes the element returned by the ref callback', () => {
    stubIntersectionObserver(false);
    const element = document.createElement('div');
    const { result } = renderHook(() => useInView<HTMLElement>());

    act(() => {
      result.current.ref(element);
    });

    expect(observers).toHaveLength(1);
    expect(observers[0].observe).toHaveBeenCalledWith(element);
  });

  it('stays not visible when the element never intersects', () => {
    stubIntersectionObserver(false);
    const element = document.createElement('div');
    const { result } = renderHook(() => useInView<HTMLElement>());

    act(() => {
      result.current.ref(element);
    });
    act(() => {
      reportIntersection(false);
    });

    expect(result.current.isInView).toBe(false);
  });

  it('does not observe anything when no element is attached', () => {
    stubIntersectionObserver(false);
    renderHook(() => useInView<HTMLElement>());

    expect(observers).toHaveLength(0);
  });
});
