/**
 * Layer guards for the ESLint flat config: keep axios imports inside the
 * designated API modules and allowlist entries.
 */

/** Test file patterns excluded from the axios import restriction. */
const TEST_FILES = ['src/**/__tests__/**', 'src/**/*.test.ts', 'src/**/*.test.tsx'];

/** Modules permitted to import axios directly. */
const AXIOS_OWNERS = ['src/services/api.tsx', 'src/services/api-error.ts'];

/** Modules that still import axios; shrink per migration (ADR 043). */
const AXIOS_ALLOWLIST = [
  'src/services/admin-api.ts',
  'src/services/api/cities.tsx',
  'src/services/api/party-search.ts',
  'src/services/api/directory.ts',
  'src/services/api/study-parties.ts',
  'src/services/api/researcher-roles.ts',
  'src/services/api/research-catalogue.ts',
  'src/services/api/researcher-directory.ts',
  'src/services/api/study-organizations.ts',
  'src/app/research/organization-transaction.ts',
  'src/app/research/resolve-pending-organizations.ts'
];

/** Restricted-imports entry banning axios outside the owners. */
const AXIOS_RESTRICTION = {
  name: 'axios',
  message:
    'Import axios only in src/services/api.tsx or src/services/api-error.ts. Use apiRequest from @/services/api-request and the ApiClient type from @/services/api (ADR 043).'
};

/** Flat config entries for the layer guards. */
const layerGuardConfigs = [
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...TEST_FILES, ...AXIOS_OWNERS, ...AXIOS_ALLOWLIST],
    rules: {
      'no-restricted-imports': ['error', { paths: [AXIOS_RESTRICTION] }]
    }
  }
];

module.exports = {
  layerGuardConfigs,
  AXIOS_ALLOWLIST,
  AXIOS_RESTRICTION,
  TEST_FILES
};
