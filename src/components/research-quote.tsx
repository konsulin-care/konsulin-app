'use client';

import { Roles } from '@/constants/roles';
import { useLocale } from '@/lib/locale';
import enPageHeader from '@/messages/en/page-header.json';
import idPageHeader from '@/messages/id/page-header.json';
import { useEffect, useState, type ReactNode } from 'react';

/** Media query of the wide lane, where the long quote pool joins the short one. */
const WIDE_QUERY = '(min-width: 768px)';

/** Quote pool family: researchers get their own lines, everyone else the participant lines. */
type QuoteRole = 'researcher' | 'participant';

/** One quote draw: the random seed and the lane it was drawn in. */
interface QuoteDraw {
  seed: number;
  wide: boolean;
}

/** Props of the research quote paragraph. */
interface ResearchQuoteProps {
  roleName?: string;
  className?: string;
}

/**
 * Narrows a raw message value to the string list it is expected to hold.
 *
 * @param value - Raw value read from a page-header catalog.
 * @returns The string quotes, or an empty list when the value is not an array.
 */
function toQuotes(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

/**
 * Maps the signed-in role to its quote pool family.
 *
 * @param roleName - role_name of the authenticated user, or undefined for guests.
 * @returns 'researcher' for the Researcher role, 'participant' otherwise.
 */
function quoteRole(roleName: string | undefined): QuoteRole {
  return roleName === Roles.Researcher ? 'researcher' : 'participant';
}

/**
 * Reads the quote pools from the page-header catalog of the active locale.
 *
 * @param locale - Active locale code.
 * @returns The home_quotes record of the matching catalog.
 */
function quotePools(locale: string): Record<string, unknown> {
  const catalog = locale === 'en' ? enPageHeader : idPageHeader;
  const pools: unknown = catalog.home_quotes;
  if (pools === null || typeof pools !== 'object') return {};
  return pools as Record<string, unknown>;
}

/**
 * Builds the candidate quotes for a role and lane.
 *
 * @param pools - home_quotes record from the page-header catalog.
 * @param role - Pool family of the signed-in role.
 * @param wide - True when the viewport is at least the md breakpoint.
 * @returns The short pool, plus the long pool on wide viewports.
 */
function quotePool(
  pools: Record<string, unknown>,
  role: QuoteRole,
  wide: boolean
): readonly string[] {
  const short = toQuotes(pools[role]);
  if (!wide) return short;
  return [...short, ...toQuotes(pools[`${role}_long`])];
}

/**
 * Draws a rotating research quote for the role and viewport lane.
 *
 * The draw happens after mount, so server rendering returns undefined and a
 * fresh quote is picked on every load.
 *
 * @param roleName - role_name of the authenticated user, or undefined for guests.
 * @returns The drawn quote, or undefined before mount or when no pool exists.
 */
export function useResearchQuote(roleName?: string): string | undefined {
  const locale = useLocale();
  const [draw, setDraw] = useState<QuoteDraw | null>(null);

  useEffect(() => {
    setDraw({
      seed: Math.random(),
      wide: window.matchMedia(WIDE_QUERY).matches
    });
  }, []);

  if (draw === null) return undefined;

  const pool = quotePool(quotePools(locale), quoteRole(roleName), draw.wide);
  if (pool.length === 0) return undefined;
  return pool[Math.floor(draw.seed * pool.length)];
}

/**
 * Renders the rotating research quote as a muted lead paragraph.
 *
 * @param props.roleName - role_name of the authenticated user, or undefined for guests.
 * @param props.className - Optional extra classes appended to the paragraph.
 * @returns The quote paragraph, or null before a quote is drawn.
 */
export function ResearchQuote({
  roleName,
  className
}: Readonly<ResearchQuoteProps>): ReactNode {
  const quote = useResearchQuote(roleName);
  if (quote === undefined) return null;
  return (
    <p
      data-testid='research-quote'
      className={`text-muted-foreground text-lead-copy ${className ?? ''}`.trim()}
    >
      {quote}
    </p>
  );
}
