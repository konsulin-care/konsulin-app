import { Roles, type UserRole } from '@/constants/roles';
import { hasPendingAssessmentClaimIntent } from '@/utils/redirect-intent';

/**
 * Canonical role preference for a multi-role account.
 *
 * Must stay in sync with `activeRoleFrom` in
 * `internal/client/session_verify.go` (the Go BFF copy).
 */
export const ROLE_PRIORITY = [
  Roles.Researcher,
  Roles.Practitioner,
  Roles.ClinicAdmin,
  Roles.Patient
] as const;

/**
 * Type guard for the roles the app can bootstrap a session with.
 *
 * @param role - The candidate role name.
 * @returns True when the value is a known non-Guest role.
 */
export function isUserRole(role: string): role is UserRole {
  return (ROLE_PRIORITY as readonly string[]).includes(role);
}

/**
 * Resolve the highest-priority role from a SuperTokens role list.
 *
 * A pending assessment-result claim pins the session to Patient so the earned
 * result lands on the patient record; otherwise ROLE_PRIORITY decides.
 *
 * @param roles - Roles from the SuperTokens `st-role` claim.
 * @returns The resolved role, defaulting to Patient.
 */
export function pickClaimRole(roles: string[] | undefined): UserRole {
  if (Array.isArray(roles)) {
    if (roles.includes(Roles.Patient) && hasPendingAssessmentClaimIntent()) {
      return Roles.Patient;
    }
    const match = ROLE_PRIORITY.find(role => roles.includes(role));
    if (match) return match;
  }
  return Roles.Patient;
}
