import { Roles } from '@/constants/roles';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/redirect-intent', () => ({
  hasPendingAssessmentClaimIntent: vi.fn()
}));

import { hasPendingAssessmentClaimIntent } from '@/utils/redirect-intent';
import { ROLE_PRIORITY, isUserRole, pickClaimRole } from '../role-priority';

describe('ROLE_PRIORITY', () => {
  it('orders Researcher before Practitioner, Clinic Admin and Patient', () => {
    expect(ROLE_PRIORITY).toEqual([
      Roles.Researcher,
      Roles.Practitioner,
      Roles.ClinicAdmin,
      Roles.Patient
    ]);
  });
});

describe('isUserRole', () => {
  it.each([
    Roles.Researcher,
    Roles.Practitioner,
    Roles.ClinicAdmin,
    Roles.Patient
  ])('accepts %s', role => {
    expect(isUserRole(role)).toBe(true);
  });

  it('rejects Guest and unknown values', () => {
    expect(isUserRole(Roles.Guest)).toBe(false);
    expect(isUserRole('')).toBe(false);
    expect(isUserRole('Superuser')).toBe(false);
  });
});

describe('pickClaimRole', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hasPendingAssessmentClaimIntent).mockReturnValue(false);
  });

  it('resolves a researcher-only account to Researcher', () => {
    expect(pickClaimRole([Roles.Researcher])).toBe(Roles.Researcher);
  });

  it('resolves Patient + Researcher to Researcher', () => {
    expect(pickClaimRole([Roles.Patient, Roles.Researcher])).toBe(
      Roles.Researcher
    );
  });

  it('resolves Clinic Admin + Researcher to Researcher', () => {
    expect(pickClaimRole([Roles.ClinicAdmin, Roles.Researcher])).toBe(
      Roles.Researcher
    );
  });

  it('resolves Practitioner over Clinic Admin and Patient', () => {
    expect(
      pickClaimRole([Roles.Patient, Roles.ClinicAdmin, Roles.Practitioner])
    ).toBe(Roles.Practitioner);
  });

  it('resolves Clinic Admin over Patient', () => {
    expect(pickClaimRole([Roles.Patient, Roles.ClinicAdmin])).toBe(
      Roles.ClinicAdmin
    );
  });

  it('keeps Patient for a patient-only account', () => {
    expect(pickClaimRole([Roles.Patient])).toBe(Roles.Patient);
  });

  it('falls back to Patient for empty or undefined roles', () => {
    expect(pickClaimRole([])).toBe(Roles.Patient);
    expect(pickClaimRole(undefined)).toBe(Roles.Patient);
  });

  it('falls back to Patient for a Guest-only account', () => {
    expect(pickClaimRole([Roles.Guest])).toBe(Roles.Patient);
  });

  it('forces Patient when an assessment result is pending', () => {
    vi.mocked(hasPendingAssessmentClaimIntent).mockReturnValue(true);

    expect(pickClaimRole([Roles.Patient, Roles.Researcher])).toBe(
      Roles.Patient
    );
  });

  it('ignores the assessment intent when the account has no Patient role', () => {
    vi.mocked(hasPendingAssessmentClaimIntent).mockReturnValue(true);

    expect(pickClaimRole([Roles.Researcher])).toBe(Roles.Researcher);
  });
});
