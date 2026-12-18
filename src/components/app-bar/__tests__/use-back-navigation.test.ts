import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ROUTE_HISTORY_MARKER_KEY,
  useBackNavigation,
  useRouteHistoryMarker
} from '../use-back-navigation';

const mockBack = vi.fn();
const mockPathname = { current: '/' };

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname.current,
  useRouter: () => ({ back: mockBack })
}));

describe('useRouteHistoryMarker', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockPathname.current = '/';
  });

  it('stores the previous pathname in sessionStorage on every route change', () => {
    const { rerender } = renderHook(() => useRouteHistoryMarker());

    expect(sessionStorage.getItem(ROUTE_HISTORY_MARKER_KEY)).toBeNull();

    mockPathname.current = '/records';
    rerender();
    expect(sessionStorage.getItem(ROUTE_HISTORY_MARKER_KEY)).toBe('/');

    mockPathname.current = '/records/42';
    rerender();
    expect(sessionStorage.getItem(ROUTE_HISTORY_MARKER_KEY)).toBe('/records');
  });
});

describe('useBackNavigation', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockBack.mockClear();
    mockPathname.current = '/records/42';
  });

  it('calls router.back() when an in-app previous pathname marker exists', () => {
    sessionStorage.setItem(ROUTE_HISTORY_MARKER_KEY, '/records');

    const { result } = renderHook(() =>
      useBackNavigation([{ label: 'Records', href: '/records' }])
    );

    const navigation = result.current;
    expect(navigation.kind).toBe('back');
    if (navigation.kind !== 'back') throw new Error('expected back');
    act(() => navigation.onClick());
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('returns an up link to the last parent href on a cold entry', () => {
    const { result } = renderHook(() =>
      useBackNavigation([
        { label: 'Home', href: '/' },
        { label: 'Records', href: '/records' }
      ])
    );

    expect(result.current).toEqual({ kind: 'link', href: '/records' });
  });

  it('returns an up link to / when there are no parents on a cold entry', () => {
    const { result } = renderHook(() => useBackNavigation());

    expect(result.current).toEqual({ kind: 'link', href: '/' });
  });

  it('returns an up link to the last parent href when alwaysUp is set despite a marker', () => {
    sessionStorage.setItem(ROUTE_HISTORY_MARKER_KEY, '/records');

    const { result } = renderHook(() =>
      useBackNavigation(
        [
          { label: 'Home', href: '/' },
          { label: 'Records', href: '/records' }
        ],
        { alwaysUp: true }
      )
    );

    expect(result.current).toEqual({ kind: 'link', href: '/records' });
  });
});
