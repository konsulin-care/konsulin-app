'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

const COLLAPSE_PROPERTY = '--collapse';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type HeadingTarget = RefObject<HTMLElement | null> | string;

/**
 * Resolve the body heading element to measure.
 *
 * @param heading Target ref or CSS selector; defaults to the page h1.
 * @returns The heading element, or null when none is mounted.
 */
function resolveHeading(heading?: HeadingTarget): HTMLElement | null {
  if (typeof heading === 'string') {
    return document.querySelector<HTMLElement>(heading);
  }
  if (heading?.current) return heading.current;
  return document.querySelector<HTMLElement>('main h1, h1');
}

/**
 * Get the current reduced-motion media query, when supported.
 *
 * @returns The media query list, or null without matchMedia support.
 */
function getReducedMotionQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || !window.matchMedia) return null;
  return window.matchMedia(REDUCED_MOTION_QUERY);
}

/**
 * Clamp a raw overlap ratio into the 0..1 collapse range.
 *
 * @param barBottom Sticky header bottom edge in viewport pixels.
 * @param headingTop Heading top edge in viewport pixels.
 * @param headingHeight Measured heading height in pixels.
 * @returns Collapse progress from 0 to 1.
 */
function computeProgress(
  barBottom: number,
  headingTop: number,
  headingHeight: number
): number {
  if (headingHeight <= 0) {
    return headingTop <= barBottom ? 1 : 0;
  }
  const raw = (barBottom - headingTop) / headingHeight;
  return Math.min(1, Math.max(0, raw));
}

/**
 * Track how far the body heading has scrolled under the sticky app bar.
 *
 * Writes progress 0..1 to the header's `--collapse` custom property and
 * returns it for React consumers. Updates are rAF-throttled, driven by
 * passive scroll and ResizeObserver. Under reduced motion it snaps to the
 * collapsed state instead of interpolating.
 *
 * @param headerRef Ref to the sticky header element.
 * @param heading Optional ref or selector for the body heading.
 * @returns Collapse progress from 0 (below the bar) to 1 (covered).
 */
export function useHeadingCollapse(
  headerRef: RefObject<HTMLElement | null>,
  heading?: HeadingTarget
): number {
  const [progress, setProgress] = useState(0);
  const headingTargetRef = useRef(heading);

  useEffect(() => {
    headingTargetRef.current = heading;
  }, [heading]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return () => {};

    const motionQuery = getReducedMotionQuery();
    let frameId: number | null = null;
    let disposed = false;

    const measure = () => {
      if (disposed) return;
      const currentHeader = headerRef.current;
      if (!currentHeader) return;

      const currentHeading = resolveHeading(headingTargetRef.current);
      if (!currentHeading) return;

      const barBottom = currentHeader.getBoundingClientRect().bottom;
      const headingRect = currentHeading.getBoundingClientRect();
      const interpolated = computeProgress(
        barBottom,
        headingRect.top,
        headingRect.height
      );
      let next = interpolated;
      if (motionQuery?.matches) {
        next = headingRect.top <= barBottom ? 1 : 0;
      }

      currentHeader.style.setProperty(COLLAPSE_PROPERTY, String(next));
      setProgress(previous => (previous === next ? previous : next));
    };

    const runFrame = (callback: FrameRequestCallback): number => {
      if (typeof window.requestAnimationFrame === 'function') {
        return window.requestAnimationFrame(callback);
      }
      return window.setTimeout(callback, 16);
    };

    const scheduleMeasure = (): void => {
      if (disposed || frameId !== null) return;
      frameId = runFrame(() => {
        frameId = null;
        measure();
      });
    };

    measure();

    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleMeasure);
      observer.observe(header);
    }
    const currentHeading = resolveHeading(headingTargetRef.current);
    if (observer && currentHeading) observer.observe(currentHeading);

    motionQuery?.addEventListener?.('change', scheduleMeasure);

    return () => {
      disposed = true;
      if (frameId !== null) {
        if (typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(frameId);
        } else {
          window.clearTimeout(frameId);
        }
      }
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      observer?.disconnect();
      motionQuery?.removeEventListener?.('change', scheduleMeasure);
    };
  }, [headerRef]);

  return progress;
}
