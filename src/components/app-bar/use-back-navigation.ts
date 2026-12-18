'use client';

import type { Crumb } from '@/components/app-bar/types';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

/** sessionStorage key storing the pathname visited before the current one. */
export const ROUTE_HISTORY_MARKER_KEY = 'konsulin_route_history_marker';

const LAST_PATHNAME_KEY = 'konsulin_last_pathname';

/**
 * Resolve the active sessionStorage instance when running in a browser.
 *
 * @returns The session storage, or null during server rendering.
 */
function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined' || !('sessionStorage' in window)) {
    return null;
  }
  return window.sessionStorage;
}

/**
 * Read whether an in-app previous pathname marker is present.
 *
 * @returns True when a previous in-app pathname was recorded.
 */
function hasHistoryMarker(): boolean {
  const marker = getSessionStorage()?.getItem(ROUTE_HISTORY_MARKER_KEY);
  return marker !== null && marker !== undefined && marker !== '';
}

/**
 * Resolve the up-navigation href from the ordered parent crumbs.
 *
 * @param parents Ordered ancestor crumbs, root first.
 * @returns The last parent href, or '/' when there are no parents.
 */
function resolveUpHref(parents?: readonly Crumb[]): string {
  return parents?.at(-1)?.href ?? '/';
}

/** Result of smart back navigation: history pop or up link. */
export type BackNavigation =
  { kind: 'back'; onClick: () => void } | { kind: 'link'; href: string };

/** Options controlling how the back control resolves its target. */
export interface BackNavigationOptions {
  /** Always link up to the last parent, even when in-app history exists. */
  alwaysUp?: boolean;
}

/**
 * Record the previous pathname in sessionStorage on every route change.
 *
 * The first visited pathname of a session is not recorded as a previous path;
 * subsequent route changes update the marker to the pathname left behind.
 *
 * @returns Nothing; the hook only maintains the marker side effect.
 */
export function useRouteHistoryMarker(): void {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    const storage = getSessionStorage();
    if (!storage) return;

    const lastPathname = storage.getItem(LAST_PATHNAME_KEY);
    if (lastPathname !== null && lastPathname !== pathname) {
      storage.setItem(ROUTE_HISTORY_MARKER_KEY, lastPathname);
    }
    storage.setItem(LAST_PATHNAME_KEY, pathname);
  }, [pathname]);
}

/**
 * Choose between popping in-app history and linking up to the last parent.
 *
 * @param parents Ordered ancestor crumbs, root first.
 * @param options Back navigation options; `alwaysUp` skips history popping.
 * @returns A back action when the current session came from another in-app
 * route, otherwise an up link to the last parent href or '/'.
 */
export function useBackNavigation(
  parents?: readonly Crumb[],
  options?: BackNavigationOptions
): BackNavigation {
  const router = useRouter();
  const pathname = usePathname();
  const [markerExists, setMarkerExists] = useState(hasHistoryMarker);

  useEffect(() => {
    setMarkerExists(hasHistoryMarker());
  }, [pathname]);

  const onBack = useCallback(() => {
    router.back();
  }, [router]);

  if (markerExists && options?.alwaysUp !== true) {
    return { kind: 'back', onClick: onBack };
  }
  return { kind: 'link', href: resolveUpHref(parents) };
}
