'use client';

import { getRolePills } from '@/components/fab/pills';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';

/**
 * Resolve the sidebar label key for a navigation destination.
 *
 * @param href - Current pathname.
 * @param role - Active user role, if any.
 * @returns `nav_home` for '/', the matching role pill label key, or undefined.
 */
export function getNavTitleKey(
  href: string,
  role: string | undefined
): string | undefined {
  if (href === '/') return 'nav_home';
  return getRolePills(role).find(pill => pill.href === href)?.label;
}

/**
 * Resolve the translated page title for a navigation destination.
 *
 * @param href - Current pathname.
 * @param fallbackKey - Page-header key used when the destination is not in the
 * sidebar.
 * @returns The translated title, or an empty string when no key resolves.
 */
export function useNavTitle(href: string, fallbackKey?: string): string {
  const { state } = useAuth();
  const t = useTranslations('page-header');
  const key = getNavTitleKey(href, state?.userInfo?.role_name) ?? fallbackKey;
  return key ? t(key) : '';
}
