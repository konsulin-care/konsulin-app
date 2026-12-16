'use client';

import { ChevronRight, MoreHorizontal } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export interface BreadcrumbProps extends React.ComponentPropsWithoutRef<'nav'> {
  label: string;
}

/**
 * Renders a navigation landmark for a breadcrumb trail.
 *
 * @param props.label Accessible name for the navigation landmark.
 * @param props.className Optional class names merged with defaults.
 * @returns The breadcrumb navigation element.
 */
const Breadcrumb = React.forwardRef<HTMLElement, BreadcrumbProps>(
  ({ label, className, ...props }, ref) => (
    <nav
      ref={ref}
      aria-label={label}
      className={cn('flex items-center gap-1', className)}
      {...props}
    />
  )
);
Breadcrumb.displayName = 'Breadcrumb';

/**
 * Renders the ordered list that holds breadcrumb entries.
 *
 * @param props Standard ordered list props.
 * @param props.className Optional class names merged with defaults.
 * @returns The breadcrumb ordered list element.
 */
const BreadcrumbList = React.forwardRef<
  HTMLOListElement,
  React.ComponentPropsWithoutRef<'ol'>
>(({ className, ...props }, ref) => (
  <ol
    ref={ref}
    className={cn(
      'text-muted-foreground flex flex-wrap items-center gap-1 text-xs',
      className
    )}
    {...props}
  />
));
BreadcrumbList.displayName = 'BreadcrumbList';

/**
 * Renders a single breadcrumb list item.
 *
 * @param props Standard list item props.
 * @param props.className Optional class names merged with defaults.
 * @returns The breadcrumb list item element.
 */
const BreadcrumbItem = React.forwardRef<
  HTMLLIElement,
  React.ComponentPropsWithoutRef<'li'>
>(({ className, ...props }, ref) => (
  <li
    ref={ref}
    className={cn('inline-flex items-center gap-1', className)}
    {...props}
  />
));
BreadcrumbItem.displayName = 'BreadcrumbItem';

export interface BreadcrumbLinkProps extends React.ComponentPropsWithoutRef<'a'> {
  href: string;
}

/**
 * Renders a breadcrumb link pointing at a real route.
 *
 * @param props.href Destination route.
 * @param props.className Optional class names merged with defaults.
 * @returns The next/link anchor element.
 */
const BreadcrumbLink = React.forwardRef<HTMLAnchorElement, BreadcrumbLinkProps>(
  ({ className, ...props }, ref) => (
    <Link
      ref={ref}
      className={cn('text-muted-foreground text-xs hover:underline', className)}
      {...props}
    />
  )
);
BreadcrumbLink.displayName = 'BreadcrumbLink';

/**
 * Renders a chevron separator between breadcrumb entries.
 *
 * @param props.className Optional class names merged with defaults.
 * @returns A presentation list item containing a chevron icon.
 */
const BreadcrumbSeparator = ({
  className,
  ...props
}: React.ComponentPropsWithoutRef<'li'>) => (
  <li
    role='presentation'
    aria-hidden='true'
    className={cn('[&>svg]:size-3', className)}
    {...props}
  >
    <ChevronRight />
  </li>
);
BreadcrumbSeparator.displayName = 'BreadcrumbSeparator';

export interface BreadcrumbEllipsisItem {
  label: string;
  href: string;
}

export interface BreadcrumbEllipsisProps extends React.ComponentPropsWithoutRef<'button'> {
  label: string;
  items: readonly BreadcrumbEllipsisItem[];
}

/**
 * Renders a button that opens a dropdown listing hidden breadcrumb links.
 *
 * @param props.label Accessible name for the ellipsis button.
 * @param props.items Hidden breadcrumb entries shown in the dropdown.
 * @param props.className Optional class names merged with defaults.
 * @returns A button trigger with a dropdown of hidden links.
 */
const BreadcrumbEllipsis = ({
  label,
  items,
  className,
  ...props
}: BreadcrumbEllipsisProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button
        type='button'
        aria-label={label}
        className={cn(
          'text-muted-foreground inline-flex items-center justify-center rounded-sm hover:underline',
          className
        )}
        {...props}
      >
        <MoreHorizontal className='size-3' aria-hidden='true' />
        <span className='sr-only'>{label}</span>
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align='start'>
      {items.map(item => (
        <DropdownMenuItem key={item.href} asChild>
          <Link href={item.href}>{item.label}</Link>
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);
BreadcrumbEllipsis.displayName = 'BreadcrumbEllipsis';

export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator
};
