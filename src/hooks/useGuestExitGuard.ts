'use client';

import { useCountdown } from '@/hooks/useCountdown';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Stay decisions after which the browser prompt is released. */
const MAX_STAY_DECISIONS = 2;

/** Anchor attribute that opts a link out of the guard. */
const SKIP_ATTRIBUTE = 'data-skip-guest-guard';

/** Cleanup returned by an effect that attaches no listener. */
const NOOP_CLEANUP = (): void => undefined;

/** Destination captured when the surface opens. */
export type GuestExitPending =
  { kind: 'link'; href: string } | { kind: 'back' };

/** Input for {@link useGuestExitGuard}. */
export interface UseGuestExitGuardParams {
  /** Whether the guard is active (guest with loaded responses). */
  enabled: boolean;
  /** Absolute claim deadline in epoch milliseconds, or null when unknown. */
  deadline: number | null;
}

/** Surface state and decision handlers returned by {@link useGuestExitGuard}. */
export interface GuestExitGuardState {
  /** Whether the confirm surface should be visible. */
  open: boolean;
  /** Destination the visitor was heading to, or null while closed. */
  pending: GuestExitPending | null;
  /** Keeps the visitor on the report and counts one stay decision. */
  handleStay: () => void;
  /** Completes the pending navigation and disarms the guard. */
  handleLeave: () => void;
  /** Disarms the guard, e.g. once the save action is taken. */
  disarm: () => void;
}

/** Mutable flag read by the popstate listener at call time. */
interface DisarmedFlag {
  current: boolean;
}

/**
 * Pushes the guard's sentinel history entry, preserving the App Router's
 * existing history state markers so client navigation keeps working.
 */
function pushSentinel(): void {
  window.history.pushState(
    { ...window.history.state, guestGuard: true },
    '',
    window.location.href
  );
}

/**
 * Whether the current history entry already carries the guard sentinel.
 *
 * @returns True when the sentinel state is in place.
 */
function hasSentinel(): boolean {
  const state = window.history.state as { guestGuard?: unknown } | null;
  return state?.guestGuard === true;
}

/**
 * Whether a click is a plain left click without keyboard modifiers.
 *
 * @param event - The captured click event.
 * @returns True when the click should be treated as in-app navigation.
 */
function isPlainClick(event: MouseEvent): boolean {
  if (event.defaultPrevented) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }
  return event.button === 0;
}

/**
 * Whether clicking the anchor navigates away inside the same origin.
 *
 * @param anchor - The clicked anchor element.
 * @returns True when the guard should intercept the navigation.
 */
function isGuardedAnchor(anchor: HTMLAnchorElement): boolean {
  const href = anchor.getAttribute('href');
  if (href === null || href === '') return false;
  if (anchor.hasAttribute('download')) return false;
  if (anchor.hasAttribute(SKIP_ATTRIBUTE)) return false;
  const anchorTarget = anchor.getAttribute('target');
  if (anchorTarget !== null && anchorTarget !== '_self') return false;
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  const samePath =
    url.pathname === window.location.pathname &&
    url.search === window.location.search;
  return !samePath;
}

/**
 * Resolves the href of an in-app anchor click that the guard should intercept.
 *
 * @param event - The captured click event.
 * @returns The href to remember, or null when the click passes through.
 */
function guardedHref(event: MouseEvent): string | null {
  if (!isPlainClick(event)) return null;
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const anchor = target.closest<HTMLAnchorElement>('a[href]');
  if (!anchor || !isGuardedAnchor(anchor)) return null;
  return anchor.getAttribute('href');
}

/**
 * Arms the native `beforeunload` prompt while the guard is active.
 *
 * @param armed - Whether the browser prompt should be registered.
 */
function useBeforeUnloadPrompt(armed: boolean): void {
  useEffect(() => {
    if (!armed) return NOOP_CLEANUP;
    const handleBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      Reflect.set(event, 'returnValue', '');
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return (): void => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [armed]);
}

/**
 * Arms the sentinel history entry, the anchor click capture and the popstate
 * listener while interception is active.
 *
 * @param active - Whether interception should be registered.
 * @param disarmed - Flag telling the popstate listener the guard is released.
 * @param onIntercept - Called with the captured destination.
 */
function useNavigationIntercept(
  active: boolean,
  disarmed: DisarmedFlag,
  onIntercept: (pending: GuestExitPending) => void
): void {
  useEffect(() => {
    if (!active) return NOOP_CLEANUP;
    if (!hasSentinel()) pushSentinel();

    const handleClick = (event: MouseEvent): void => {
      const href = guardedHref(event);
      if (href === null) return;
      event.preventDefault();
      event.stopPropagation();
      onIntercept({ kind: 'link', href });
    };

    const handlePopState = (): void => {
      if (disarmed.current) return;
      pushSentinel();
      onIntercept({ kind: 'back' });
    };

    document.addEventListener('click', handleClick, true);
    window.addEventListener('popstate', handlePopState);
    return (): void => {
      document.removeEventListener('click', handleClick, true);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [active, disarmed, onIntercept]);
}

/**
 * Guards leaving a guest report while the save window is still open.
 *
 * Registers a `beforeunload` prompt, intercepts in-app anchor clicks and
 * browser back navigation once per mount, and exposes the state of the
 * confirm surface together with its stay, leave and disarm handlers.
 *
 * @param params - Whether the guard is enabled and the claim deadline.
 * @returns Surface state and decision handlers.
 */
export function useGuestExitGuard({
  enabled,
  deadline
}: UseGuestExitGuardParams): GuestExitGuardState {
  const router = useRouter();
  const { expired } = useCountdown(deadline);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<GuestExitPending | null>(null);
  const [stayDecisions, setStayDecisions] = useState(0);
  const [intercepts, setIntercepts] = useState(0);
  const [disarmed, setDisarmed] = useState(false);
  const disarmedRef = useRef(false);

  const windowOpen = deadline === null || !expired;
  const armed =
    enabled && windowOpen && !disarmed && stayDecisions < MAX_STAY_DECISIONS;

  const handleIntercept = useCallback((next: GuestExitPending): void => {
    setPending(next);
    setOpen(true);
    setIntercepts(count => count + 1);
  }, []);

  useBeforeUnloadPrompt(armed);
  useNavigationIntercept(
    armed && intercepts === 0,
    disarmedRef,
    handleIntercept
  );

  const handleStay = useCallback((): void => {
    setOpen(false);
    setPending(null);
    setStayDecisions(count => count + 1);
  }, []);

  const handleLeave = useCallback((): void => {
    disarmedRef.current = true;
    setDisarmed(true);
    setOpen(false);
    setPending(null);
    if (pending === null) return;
    if (pending.kind === 'back') {
      window.history.back();
      return;
    }
    router.push(pending.href);
  }, [pending, router]);

  const disarm = useCallback((): void => {
    disarmedRef.current = true;
    setDisarmed(true);
    setOpen(false);
    setPending(null);
  }, []);

  return { open, pending, handleStay, handleLeave, disarm };
}
