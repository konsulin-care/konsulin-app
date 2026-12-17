import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHeadingCollapse } from '../use-heading-collapse';

interface MockRect {
  top: number;
  height: number;
}

function makeRect(top: number, height: number): DOMRect {
  return {
    top,
    height,
    bottom: top + height,
    left: 0,
    right: 300,
    width: 300,
    x: 0,
    y: top,
    toJSON: () => ({})
  } as DOMRect;
}

function setRect(element: HTMLElement, rect: MockRect) {
  element.getBoundingClientRect = () => makeRect(rect.top, rect.height);
}

function flushAnimationFrames(callback: FrameRequestCallback): number {
  callback(0);
  return 1;
}

describe('useHeadingCollapse', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', flushAnimationFrames);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      }
    );
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.matchMedia = originalMatchMedia;
  });

  it('reports 0 below the bar and 1 when fully covered', () => {
    const header = document.createElement('header');
    const heading = document.createElement('h1');
    document.body.append(header, heading);
    setRect(header, { top: 0, height: 56 });
    setRect(heading, { top: 200, height: 40 });

    const headerRef = { current: header };
    const headingRef = { current: heading };
    const { result } = renderHook(() =>
      useHeadingCollapse(headerRef, headingRef)
    );

    expect(result.current).toBe(0);
    expect(header.style.getPropertyValue('--collapse')).toBe('0');

    setRect(heading, { top: 16, height: 40 });
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });

    expect(result.current).toBe(1);
    expect(header.style.getPropertyValue('--collapse')).toBe('1');

    header.remove();
    heading.remove();
  });

  it('divides by measured heading height for multi-line headings', () => {
    const header = document.createElement('header');
    const heading = document.createElement('h1');
    document.body.append(header, heading);
    setRect(header, { top: 0, height: 56 });
    setRect(heading, { top: 56, height: 120 });

    const { result } = renderHook(() =>
      useHeadingCollapse({ current: header }, { current: heading })
    );

    expect(result.current).toBe(0);

    setRect(heading, { top: -4, height: 120 });
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });

    expect(result.current).toBeCloseTo(0.5);
    expect(Number(header.style.getPropertyValue('--collapse'))).toBeCloseTo(
      0.5
    );

    header.remove();
    heading.remove();
  });

  it('snaps to collapsed under prefers-reduced-motion without interpolation', () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }) as unknown as typeof window.matchMedia;

    const header = document.createElement('header');
    const heading = document.createElement('h1');
    document.body.append(header, heading);
    setRect(header, { top: 0, height: 56 });
    setRect(heading, { top: 36, height: 120 });

    const { result } = renderHook(() =>
      useHeadingCollapse({ current: header }, { current: heading })
    );

    expect(result.current).toBe(1);
    expect(header.style.getPropertyValue('--collapse')).toBe('1');

    header.remove();
    heading.remove();
  });
});
