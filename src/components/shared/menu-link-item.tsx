'use client';

import Link from 'next/link';
import type { ComponentType } from 'react';

import { DropdownMenuItem as DropdownItem } from '@/components/ui/dropdown-menu';

interface MenuLinkItemProps {
  /** Destination the whole menu row links to. */
  href: string;
  /** Icon rendered before the label. */
  icon: ComponentType<{ className?: string }>;
  /** Visible row label. */
  label: string;
}

/**
 * Dropdown menu row whose whole area is a link with an icon and a label.
 *
 * @param props - Link target, icon component and visible label
 * @returns The dropdown item wrapping the link row
 */
export default function MenuLinkItem({
  href,
  icon: Icon,
  label
}: Readonly<MenuLinkItemProps>) {
  return (
    <DropdownItem className='cursor-pointer p-0'>
      <Link href={href} className='flex w-full items-center px-2 py-1.5'>
        <Icon className='text-foreground mr-3 h-4 w-4' />
        <span className='text-foreground text-sm font-medium'>{label}</span>
      </Link>
    </DropdownItem>
  );
}
