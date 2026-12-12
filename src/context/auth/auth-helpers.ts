import { type UserRole } from '@/constants/roles';
import type { UserProfile } from '@/services/api';
import {
  type ProfileResource,
  type RoleProfile
} from '@/services/role-profiles';
import { mergeNames } from '@/utils/helper';
import { isProfileCompleteFromFHIR } from '@/utils/profileCompleteness';
import { roleToFhirResource } from '@/utils/role-fhir';
import { isUserRole, pickClaimRole } from '@/utils/role-priority';
import type { IStateUserInfo } from './authTypes';

/**
 * Extract the photo URL from a FHIR profile.
 *
 * @param profile - The FHIR profile (Patient or Practitioner).
 * @returns The photo URL string, or empty string if absent.
 */
export function extractPhotoUrl(profile: ProfileResource | null): string {
  return profile?.photo?.[0]?.url ?? '';
}

/**
 * Build the login payload from the active profile resource.
 *
 * @param userId - The user's ID.
 * @param role - The active role.
 * @param superTokensRoles - Array of SuperTokens roles.
 * @param profile - The FHIR profile resource.
 * @param roleProfiles - Map of role to RoleProfile.
 * @returns IStateUserInfo payload for the auth state.
 */
export function buildLoginPayload(
  userId: string,
  role: UserRole,
  superTokensRoles: string[] | undefined,
  profile: ProfileResource,
  roleProfiles: Record<string, RoleProfile | null>
): IStateUserInfo {
  return {
    userId,
    role_name: role,
    roles: superTokensRoles,
    email: profile.telecom?.find(item => item.system === 'email')?.value,
    profile_picture: extractPhotoUrl(profile),
    fullname: mergeNames(profile.name),
    fhirId: profile.id ?? '',
    organizationId: roleProfiles[role]?.organizationId,
    profile_complete: isProfileCompleteFromFHIR(profile),
    roleProfiles,
    fullProfile: profile,
    cachedAt: Date.now()
  };
}

/**
 * True when every non-null role profile carries its full resource.
 *
 * @param roleProfiles - Map of role to RoleProfile.
 * @returns True if all non-null profiles have a resource.
 */
export function roleProfilesCarryResources(
  roleProfiles: Record<string, RoleProfile | null> | undefined
): boolean {
  if (!roleProfiles) return false;
  return Object.values(roleProfiles).every(
    profile => profile === null || Boolean(profile.resource)
  );
}

/**
 * True when every non-null role profile's resource type matches the role's
 * backing FHIR resource.
 *
 * @param roleProfiles - Map of role to RoleProfile.
 * @returns True if all resource types match.
 */
export function roleProfilesCarryMatchingTypes(
  roleProfiles: Record<string, RoleProfile | null> | undefined
): boolean {
  if (!roleProfiles) return true;
  return Object.entries(roleProfiles).every(([role, profile]) => {
    if (profile === null) return true;
    if (!profile.resource) return false;
    return profile.resource.resourceType === roleToFhirResource(role);
  });
}

/**
 * True when a cached profile can serve the session.
 *
 * @param cached - The cached UserProfile, or null.
 * @param superTokensRoles - Array of SuperTokens roles.
 * @returns True if the cache is usable.
 */
export function isCacheUsable(
  cached: UserProfile | null,
  superTokensRoles: string[] | undefined
): boolean {
  if (!cached) return false;
  if (!cached.fullname && !cached.fhirId) return false;
  const isMultiRole =
    Array.isArray(superTokensRoles) && superTokensRoles.length > 1;
  return (
    roleProfilesCarryMatchingTypes(cached.roleProfiles) &&
    (!isMultiRole || roleProfilesCarryResources(cached.roleProfiles))
  );
}

/**
 * Accept a stored cookie or claim role only when the account actually holds it.
 *
 * A role that is not in the SuperTokens role list cannot drive the session, so
 * it is dropped with a warning instead of being adopted silently.
 *
 * @param source - Where the candidate role came from, used for logging.
 * @param role - The candidate role name, if any.
 * @param superTokensRoles - Roles granted to the account.
 * @returns The granted UserRole, or undefined when rejected or absent.
 */
function acceptGrantedRole(
  source: 'cookie' | 'claim',
  role: string | undefined,
  superTokensRoles: string[] | undefined
): UserRole | undefined {
  if (!role) return undefined;
  if (!isGranted(role, superTokensRoles)) {
    console.warn(
      `[auth] ignoring un-granted ${source} role`,
      role,
      superTokensRoles
    );
    return undefined;
  }
  return isUserRole(role) ? role : undefined;
}

/**
 * True when the role is in the account's SuperTokens role list.
 *
 * @param role - The role to check.
 * @param superTokensRoles - Roles granted to the account.
 * @returns True if the account holds the role.
 */
function isGranted(
  role: string,
  superTokensRoles: string[] | undefined
): boolean {
  return Array.isArray(superTokensRoles) && superTokensRoles.includes(role);
}

/**
 * Resolve the active user role from the stored cookie role, the verified
 * `st-active-role` claim, and the SuperTokens role list.
 *
 * A granted cookie role is the user's expressed choice and wins. The claim is
 * the backend-authoritative fallback, and the shared priority list decides for
 * accounts that have neither — so a Researcher is never resolved to Patient.
 *
 * @param params.cookieRole - Role persisted in the BFF auth cookie.
 * @param params.claimRole - Verified `st-active-role` claim (`active_role`).
 * @param params.superTokensRoles - Roles from the SuperTokens role claim.
 * @returns The resolved UserRole.
 */
export function resolveActiveRole({
  cookieRole,
  claimRole,
  superTokensRoles
}: {
  cookieRole?: string;
  claimRole?: string;
  superTokensRoles?: string[];
}): UserRole {
  return (
    acceptGrantedRole('cookie', cookieRole, superTokensRoles) ??
    acceptGrantedRole('claim', claimRole, superTokensRoles) ??
    pickClaimRole(superTokensRoles)
  );
}

export { type UserRole } from '@/constants/roles';
