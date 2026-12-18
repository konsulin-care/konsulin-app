'use client';

import { AppBar } from '@/components/app-bar';
import { useResearchQuote } from '@/components/research-quote';
import { useAuth } from '@/context/auth/authContext';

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
  const quote = useResearchQuote(authState.userInfo?.role_name);

  return <AppBar subtitle={quote} showBack={false} />;
}
