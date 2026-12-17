'use client';

import { cn } from '@/lib/utils';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';

interface PageHeadingContextValue {
  title: string;
  setTitle: (title: string) => void;
}

const PageHeadingContext = createContext<PageHeadingContextValue | null>(null);

interface PageHeadingProviderProps {
  children: ReactNode;
}

/**
 * Shares the rendered page heading text with the app bar.
 *
 * @param props.children App subtree containing at most one PageHeading.
 * @returns The provider wrapping the subtree.
 */
export function PageHeadingProvider({
  children
}: Readonly<PageHeadingProviderProps>) {
  const [title, setTitle] = useState('');
  const value = useMemo(() => ({ title, setTitle }), [title]);

  return (
    <PageHeadingContext.Provider value={value}>
      {children}
    </PageHeadingContext.Provider>
  );
}

/**
 * Reads the current page heading text published inside a PageHeadingProvider.
 *
 * @returns The published heading text, or an empty string without a provider.
 */
export function usePageHeading(): string {
  return useContext(PageHeadingContext)?.title ?? '';
}

interface PageHeadingProps {
  children: ReactNode;
  className?: string;
}

const PAGE_HEADING_CLASSNAME =
  'text-foreground text-2xl font-extrabold tracking-tight text-balance md:text-3xl';

/**
 * Renders the page body h1 and publishes its rendered text to the app bar.
 *
 * @param props.children Heading content, including links or skeletons.
 * @param props.className Optional extra classes merged onto the h1.
 * @returns The page heading element.
 */
export function PageHeading({
  children,
  className
}: Readonly<PageHeadingProps>) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const setTitle = useContext(PageHeadingContext)?.setTitle;

  useEffect(() => {
    setTitle?.(headingRef.current?.textContent?.trim() ?? '');
    return () => {
      setTitle?.('');
    };
  }, [children, setTitle]);

  return (
    <h1 ref={headingRef} className={cn(PAGE_HEADING_CLASSNAME, className)}>
      {children}
    </h1>
  );
}
