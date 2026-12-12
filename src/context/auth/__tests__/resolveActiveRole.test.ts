import { Roles } from '@/constants/roles';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/redirect-intent', () => ({
  clearIntent: vi.fn(),
  clearRedirectIntent: vi.fn(),
  getIntent: vi.fn(),
  getRedirectIntent: vi.fn(),
  hasPendingAssessmentClaimIntent: vi.fn(),
  saveIntent: vi.fn()
}));

vi.mock('supertokens-auth-react/recipe/session', () => ({
  useSessionContext: vi.fn(),
  getClaimValue: vi.fn()
}));

vi.mock('supertokens-web-js/recipe/userroles', () => ({
  UserRoleClaim: 'user-role'
}));

vi.mock('@/services/auth', () => ({
  getAuthCookieSession: vi.fn(),
  restoreAuthCookie: vi.fn()
}));

vi.mock('@/services/profile', () => ({
  getProfileByIdentifier: vi.fn()
}));

vi.mock('@/services/anonymous-session', () => ({
  ensureAnonymousSession: vi.fn()
}));

vi.mock('@/services/api', () => ({
  setCurrentUserId: vi.fn(),
  getCurrentUserId: vi.fn(() => null)
}));

vi.mock('@/lib/indexeddb', () => ({
  dbGet: vi.fn(),
  dbSet: vi.fn(),
  migrateLocalStorage: vi.fn(),
  STORES: {}
}));

vi.mock('@/utils/role-fhir', () => ({
  roleToFhirResource: vi.fn(() => 'Patient')
}));

vi.mock('@/utils/profileCompleteness', () => ({
  isProfileCompleteFromFHIR: vi.fn(() => true)
}));

vi.mock('@/utils/helper', () => ({
  mergeNames: vi.fn(() => 'Test User')
}));

import { hasPendingAssessmentClaimIntent } from '@/utils/redirect-intent';
import { resolveActiveRole } from '../authContext';

describe('resolveActiveRole', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hasPendingAssessmentClaimIntent).mockReturnValue(false);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('resolves Researcher for a researcher-only account', () => {
    expect(resolveActiveRole({ superTokensRoles: [Roles.Researcher] })).toBe(
      Roles.Researcher
    );
  });

  it('resolves Patient + Researcher to Researcher', () => {
    expect(
      resolveActiveRole({
        superTokensRoles: [Roles.Patient, Roles.Researcher]
      })
    ).toBe(Roles.Researcher);
  });

  it('resolves Patient when a pending claim intent exists and roles include Patient', () => {
    vi.mocked(hasPendingAssessmentClaimIntent).mockReturnValue(true);

    expect(
      resolveActiveRole({
        superTokensRoles: [Roles.Patient, Roles.Practitioner]
      })
    ).toBe(Roles.Patient);
  });

  it('keeps a granted cookie role over the claim', () => {
    expect(
      resolveActiveRole({
        cookieRole: Roles.Practitioner,
        claimRole: Roles.ClinicAdmin,
        superTokensRoles: [Roles.Patient, Roles.Practitioner, Roles.ClinicAdmin]
      })
    ).toBe(Roles.Practitioner);
  });

  it('keeps the cookie role even when a claim intent is pending', () => {
    vi.mocked(hasPendingAssessmentClaimIntent).mockReturnValue(true);

    expect(
      resolveActiveRole({
        cookieRole: Roles.Practitioner,
        superTokensRoles: [Roles.Patient, Roles.Practitioner]
      })
    ).toBe(Roles.Practitioner);
  });

  it('uses the claim when no cookie role is stored', () => {
    expect(
      resolveActiveRole({
        claimRole: Roles.ClinicAdmin,
        superTokensRoles: [Roles.Patient, Roles.ClinicAdmin]
      })
    ).toBe(Roles.ClinicAdmin);
  });

  it('ignores an un-granted cookie role and falls back to the claim', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(
      resolveActiveRole({
        cookieRole: Roles.Patient,
        claimRole: Roles.Researcher,
        superTokensRoles: [Roles.Researcher]
      })
    ).toBe(Roles.Researcher);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('un-granted cookie role'),
      Roles.Patient,
      [Roles.Researcher]
    );
  });

  it('ignores an un-granted claim role and resolves by priority', () => {
    expect(
      resolveActiveRole({
        claimRole: Roles.ClinicAdmin,
        superTokensRoles: [Roles.Patient, Roles.Researcher]
      })
    ).toBe(Roles.Researcher);
  });

  it('keeps the Practitioner default when no cookie or claim role exists', () => {
    expect(
      resolveActiveRole({
        superTokensRoles: [Roles.Patient, Roles.Practitioner]
      })
    ).toBe(Roles.Practitioner);
  });

  it('resolves Patient for patient-only roles', () => {
    expect(resolveActiveRole({ superTokensRoles: [Roles.Patient] })).toBe(
      Roles.Patient
    );
  });

  it('falls back to Patient without any role information', () => {
    expect(resolveActiveRole({})).toBe(Roles.Patient);
  });
});
