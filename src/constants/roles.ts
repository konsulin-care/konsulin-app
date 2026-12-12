// all known roles must be defined here. This
// constant wasn't intended to be used to represent
// FHIR resources
export const Roles = {
  Practitioner: 'Practitioner',
  Patient: 'Patient',
  Guest: 'Guest',
  ClinicAdmin: 'Clinic Admin',
  Researcher: 'Researcher'
} as const;

/** Roles a session can bootstrap with (every role except Guest). */
export type UserRole = Exclude<
  (typeof Roles)[keyof typeof Roles],
  typeof Roles.Guest
>;
