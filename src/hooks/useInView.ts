'use client';

import type { RefCallback } from 'react';
import { useCallback, useEffect, useState } from 'react';

/** Options controlling the viewport observation. */
export interface UseInViewOptions {
  /** Intersection ratio that counts as visible (default: 0). */
  threshold?: number;
  /** Observer root margin, e.g. `'0px 0px -10% 0px'` (default: `'0px'`). */
  rootMargin?: string;
  /** Stop observing after the first intersection (default: true). */
  once?: boolean;
}

/** Handle returned by {@link useInView}. */
export interface UseInViewResult<T extends Element> {
  /** Ref callback to attach to the element being observed. */
  ref: RefCallback<T>;
  /** True once the element has intersected the viewport. */
  isInView: boolean;
}

/**
 * Reports whether an element has entered the viewport.
 *
 * Starts as not visible and flips to visible when the IntersectionObserver
 * reports the first intersecting entry. Without browser support for
 * IntersectionObserver the hook stays not visible and never throws.
 *
 * @param options - Threshold, root margin and one-shot observation flag.
 * @returns A ref callback to attach to the observed element plus the flag.
 */
export function useInView<T extends Element = HTMLElement>(
  options?: UseInViewOptions
): UseInViewResult<T> {
  const { threshold = 0, rootMargin = '0px', once = true } = options ?? {};
  const [element, setElement] = useState<T | null>(null);
  const [isInView, setIsInView] = useState(false);

  const ref = useCallback<RefCallback<T>>(node => {
    setElement(node);
  }, []);

  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') {
      return () => {};
    }

    const observer = new IntersectionObserver(
      entries => {
        const entry = entries.at(-1);
        if (!entry?.isIntersecting) {
          if (!once) setIsInView(false);
          return;
        }
        setIsInView(true);
        if (once) observer.disconnect();
      },
      { threshold, rootMargin }
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [element, once, rootMargin, threshold]);

  return { ref, isInView };
}
