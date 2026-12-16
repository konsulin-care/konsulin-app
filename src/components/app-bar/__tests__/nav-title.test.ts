import { describe, expect, it, vi } from 'vitest';
import { getNavTitleKey } from '../nav-title';

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({ state: {} })
}));

vi.mock('@/i18n', () => ({
  useTranslations: () => (key: string) => key
}));

describe('getNavTitleKey', () => {
  it.each(['Patient', 'Practitioner', 'Clinic Admin', 'Researcher', 'Guest'])(
    "returns 'nav_home' for '/' for the %s role",
    role => {
      expect(getNavTitleKey('/', role)).toBe('nav_home');
    }
  );

  it('returns undefined for an unknown role on /', () => {
    expect(getNavTitleKey('/', undefined)).toBe('nav_home');
  });

  it('returns the role-specific pill key for a shared href', () => {
    expect(getNavTitleKey('/assessments', 'Patient')).toBe('pill_self_checkup');
    expect(getNavTitleKey('/assessments', 'Practitioner')).toBe(
      'pill_health_screening'
    );
  });

  it('returns undefined for an href that is not a sidebar destination', () => {
    expect(getNavTitleKey('/recommendation', 'Patient')).toBeUndefined();
    expect(getNavTitleKey('/recommendation', 'Practitioner')).toBeUndefined();
  });
});
