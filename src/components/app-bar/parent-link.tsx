'use client';

import type { Crumb } from '@/components/app-bar/types';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import { ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';

interface ParentLinkProps {
  parent: Crumb;
}

/**
 * Renders the phone-only hierarchical back link to the parent crumb.
 *
 * @param props.parent The parent crumb to link to.
 * @returns The parent link with a chevron, truncated label and 44px hit area.
 */
export function ParentLink({ parent }: ParentLinkProps) {
  const t = useTranslations('page-header');
  const label = parent.label;

  return (
    <Link
      href={parent.href}
      aria-label={t('back_to', { label: label ?? '' })}
      className='text-foreground relative inline-flex items-center gap-1 after:absolute after:inset-x-0 after:-inset-y-3 md:hidden'
    >
      <ChevronLeftIcon className='size-5 shrink-0' aria-hidden='true' />
      {label === undefined ? (
        <Skeleton className='h-3 w-20' />
      ) : (
        <span className='max-w-[24ch] truncate' title={label}>
          {label}
        </span>
      )}
    </Link>
  );
}
