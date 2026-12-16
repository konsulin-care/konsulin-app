'use client';

import type { Crumb } from '@/components/app-bar/types';
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import { Fragment } from 'react';

interface CrumbLinkProps {
  crumb: Crumb;
}

/**
 * Renders a single breadcrumb link with truncation and a skeleton fallback.
 *
 * @param props.crumb The ancestor crumb to render.
 * @returns The breadcrumb link element.
 */
function CrumbLink({ crumb }: CrumbLinkProps) {
  return (
    <BreadcrumbLink
      href={crumb.href}
      title={crumb.label}
      className='inline-block max-w-[24ch] truncate'
    >
      {crumb.label === undefined ? (
        <Skeleton className='h-3 w-16' />
      ) : (
        crumb.label
      )}
    </BreadcrumbLink>
  );
}

interface TrailListProps {
  parents: readonly Crumb[];
}

/**
 * Renders an ordered list containing every crumb and its separators.
 *
 * @param props.parents The ordered ancestor crumbs.
 * @returns The breadcrumb ordered list.
 */
function TrailList({ parents }: TrailListProps) {
  return (
    <BreadcrumbList>
      {parents.map((parent, index) => (
        <Fragment key={parent.href}>
          {index > 0 ? <BreadcrumbSeparator /> : null}
          <BreadcrumbItem>
            <CrumbLink crumb={parent} />
          </BreadcrumbItem>
        </Fragment>
      ))}
    </BreadcrumbList>
  );
}

interface AppBarTrailProps {
  parents: readonly Crumb[];
}

/**
 * Renders the desktop app-bar breadcrumb trail.
 *
 * With fewer than three parents a single list is shown. With three or more,
 * medium screens show a collapsed first/ellipsis/last trail while large
 * screens show the full trail.
 *
 * @param props.parents Ordered ancestor crumbs, root first.
 * @returns The breadcrumb trail markup.
 */
export function AppBarTrail({ parents }: AppBarTrailProps) {
  const t = useTranslations('page-header');
  const label = t('breadcrumb');

  if (parents.length < 3) {
    return (
      <Breadcrumb label={label} className='hidden md:flex'>
        <TrailList parents={parents} />
      </Breadcrumb>
    );
  }

  const first = parents[0];
  const last = parents.at(-1);
  const middle = parents.slice(1, -1).map(crumb => ({
    label: crumb.label ?? '',
    href: crumb.href
  }));

  return (
    <>
      <Breadcrumb label={label} className='hidden md:flex lg:hidden'>
        <BreadcrumbList>
          <BreadcrumbItem>
            <CrumbLink crumb={first} />
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbEllipsis label={t('show_path')} items={middle} />
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <CrumbLink crumb={last} />
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Breadcrumb label={label} className='hidden lg:flex'>
        <TrailList parents={parents} />
      </Breadcrumb>
    </>
  );
}
