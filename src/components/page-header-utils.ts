import { Roles } from '@/constants/roles';

/** Roles whose home path '/' renders the research page. */
const RESEARCH_HOME_ROLES = new Set<string>([
  Roles.Patient,
  Roles.Guest,
  Roles.Researcher
]);

/** Strips a single trailing slash, leaving the root path untouched. */
export function normalizePathname(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/')
    ? pathname.slice(0, -1)
    : pathname;
}

/**
 * Returns true when the current user sees the research page on '/'.
 * Unauthenticated visitors also land on the research home.
 */
export function isResearchHome(
  pathname: string,
  role: string | undefined,
  isAuthenticated: boolean
): boolean {
  if (pathname !== '/') return false;
  if (!isAuthenticated) return true;
  return RESEARCH_HOME_ROLES.has(role ?? '');
}

/** Resolves the display name, falling back to email for placeholder values. */
export function getDisplayName(
  userInfo: { fullname?: string; email?: string } | undefined
): string | undefined {
  if (!userInfo?.fullname || userInfo.fullname.trim() === '-') {
    return userInfo?.email;
  }
  return userInfo?.fullname;
}

/** Returns true when the header reminder cards are suppressed for the route. */
export function shouldHideSessionCard(
  pathname: string,
  researchHome: boolean,
  hideUpcomingSession: boolean | undefined
): boolean {
  return (
    (hideUpcomingSession ?? false) || pathname === '/research' || researchHome
  );
}
