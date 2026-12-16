import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

interface ContentWrapperProps {
  className?: HTMLAnchorElement['className'];
  children: ReactNode;
}

/**
 * Renders the main page content surface below the app bar.
 *
 * @param props.className - Additional classes merged onto the root element.
 * @param props.children - Content rendered inside the wrapper.
 * @returns The content wrapper element.
 */
export default function ContentWraper({
  className,
  children
}: ContentWrapperProps) {
  return (
    <div
      className={cn(
        'bg-background min-h-screen overflow-x-clip pb-20 md:pb-8',
        className
      )}
    >
      {children}
    </div>
  );
}
