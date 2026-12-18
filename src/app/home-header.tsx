'use client';

import { AppBar } from '@/components/app-bar';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { useEffect, useState } from 'react';

/** Media query of the wide lane, where the long quote pool joins the short one. */
const WIDE_QUERY = '(min-width: 768px)';

/** Quote pool family: researchers get their own lines, everyone else the participant lines. */
type QuoteRole = 'researcher' | 'participant';

/** One quote draw: the random seed and the lane it was drawn in. */
interface QuoteDraw {
  seed: number;
  wide: boolean;
}

/**
 * Maps the signed-in role to its quote pool family.
 *
 * @param role - role_name of the authenticated user, or undefined for guests.
 * @returns 'researcher' for the Researcher role, 'participant' otherwise.
 */
function quoteRole(role: string | undefined): QuoteRole {
  return role === Roles.Researcher ? 'researcher' : 'participant';
}

/**
 * Narrows a raw message value to the string list it is expected to hold.
 *
 * @param value - Raw value read from the page-header messages.
 * @returns The string quotes, or an empty list when the value is not an array.
 */
function toQuotes(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

/**
 * Builds the candidate quotes for a role and lane.
 *
 * @param raw - Raw message reader for the page-header namespace.
 * @param role - Pool family of the signed-in role.
 * @param wide - True when the viewport is at least the md breakpoint.
 * @returns The short pool, plus the long pool on wide viewports.
 */
function quotePool(
  raw: (key: string) => unknown,
  role: QuoteRole,
  wide: boolean
): readonly string[] {
  const short = toQuotes(raw(`home_quotes.${role}`));
  if (!wide) return short;
  return [...short, ...toQuotes(raw(`home_quotes.${role}_long`))];
}

/**
 * Renders the hub app bar with a rotating research quote as its subtitle.
 *
 * The quote replaces the greeting so the display name is never repeated in the
 * bar. It is drawn after mount, so the server-rendered bar carries no subtitle
 * and a fresh quote is picked on every load.
 *
 * @returns The app bar element for the home and dashboard routes.
 */
export default function HomeHeader() {
  const { state: authState } = useAuth();
  const t = useTranslations('page-header');
  const [draw, setDraw] = useState<QuoteDraw | null>(null);

  useEffect(() => {
    setDraw({
      seed: Math.random(),
      wide: window.matchMedia(WIDE_QUERY).matches
    });
  }, []);

  const readRaw = (key: string): unknown => t.raw(key);
  const pool =
    draw === null
      ? []
      : quotePool(readRaw, quoteRole(authState.userInfo?.role_name), draw.wide);
  const quote =
    draw === null || pool.length === 0
      ? undefined
      : pool[Math.floor(draw.seed * pool.length)];

  return <AppBar subtitle={quote} showBack={false} />;
}
