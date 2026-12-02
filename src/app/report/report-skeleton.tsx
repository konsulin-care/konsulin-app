'use client';

import { Skeleton } from '@/components/ui/skeleton';

/**
 * Loading placeholder for the research report.
 *
 * Mirrors the report's main blocks (hero, result cards, trail) inside the
 * shared page shell so the layout does not jump when the data resolves.
 *
 * @returns The skeleton blocks shown while the report data loads.
 */
export function ReportSkeleton() {
  return (
    <div data-testid='report-skeleton' aria-busy='true' className='space-y-4'>
      <div className='space-y-3'>
        <Skeleton className='h-6 w-3/4' />
        <Skeleton className='h-3 w-1/2' />
        <Skeleton className='h-2 w-full' />
      </div>

      <div className='border-border space-y-3 rounded-xl border p-4'>
        <Skeleton className='h-4 w-1/3' />
        <Skeleton className='h-2 w-full' />
        <Skeleton className='h-2 w-5/6' />
        <Skeleton className='h-2 w-4/6' />
      </div>

      <div className='space-y-2'>
        <Skeleton className='h-3 w-full' />
        <Skeleton className='h-3 w-2/3' />
      </div>
    </div>
  );
}
