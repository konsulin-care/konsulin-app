'use client';

import { AppBar, useNavTitle } from '@/components/app-bar';
import {
  getDisplayName,
  normalizePathname
} from '@/components/page-header-utils';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { usePathname } from 'next/navigation';

/**
 * Renders the hub home app bar with a greeting subtitle and no parents.
 *
 * Titles the bar with the dashboard label on '/dashboard' and the sidebar Home
 * label elsewhere, and greets the signed-in display name or the guest label.
 *
 * @returns The app bar element for the home and dashboard routes.
 */
export default function HomeHeader() {
  const pathname = normalizePathname(usePathname());
  const { state: authState } = useAuth();
  const t = useTranslations('page-header');
  const homeTitle = useNavTitle('/');
  const title = pathname === '/dashboard' ? t('dashboard') : homeTitle;
  const name = authState.isAuthenticated
    ? (getDisplayName(authState.userInfo) ?? t('guest'))
    : t('guest');

  return <AppBar title={title} subtitle={t('subtitle_greeting', { name })} />;
}
