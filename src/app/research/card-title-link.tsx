import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

/** Props of the shared card title link. */
export interface CardTitleLinkProps {
  /** Target route of the stretched whole-card link. */
  href: string;
  /** Card title shown clamped to two lines. */
  title: string;
}

const TITLE_ROW_CLASS =
  'text-foreground flex min-h-11 items-start gap-1 text-base font-semibold';

/**
 * Card title row: a bold heading wrapping a whole-card link with a clamped
 * title and a trailing chevron.
 *
 * @param props - Link target and card title.
 * @returns The title row element.
 */
export function CardTitleLink({ href, title }: Readonly<CardTitleLinkProps>) {
  return (
    <h3 className={TITLE_ROW_CLASS}>
      <Link
        href={href}
        className='flex items-start gap-1 after:absolute after:inset-0'
      >
        <span className='line-clamp-2'>{title}</span>
        <ChevronRight className='mt-0.5 h-4 w-4 shrink-0' aria-hidden='true' />
      </Link>
    </h3>
  );
}
