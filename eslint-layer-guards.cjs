/**
 * Layer guards for the ESLint flat config: keep axios imports inside the
 * designated API modules and prevent UI layers from resolving the API client.
 */

/** Test file patterns excluded from the layer restrictions. */
const TEST_FILES = ['src/**/__tests__/**', 'src/**/*.test.ts', 'src/**/*.test.tsx'];

/** Modules permitted to import axios directly. */
const AXIOS_OWNERS = ['src/services/api.tsx', 'src/services/api-error.ts'];

/** Restricted-imports entry banning axios outside the owners. */
const AXIOS_RESTRICTION = {
  name: 'axios',
  message:
    'Import axios only in src/services/api.tsx or src/services/api-error.ts. Use apiRequest from @/services/api-request and the ApiClient type from @/services/api (ADR 043).'
};

/** Restricted-imports entry banning direct getAPI resolution in UI layers. */
const GETAPI_RESTRICTION = {
  name: '@/services/api',
  importNames: ['getAPI'],
  message:
    'Components, app routes and hooks must not resolve the client. Call a service function (ADR 043).'
};

/** Flat config entries for the layer guards. */
const layerGuardConfigs = [
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...TEST_FILES, ...AXIOS_OWNERS],
    rules: {
      'no-restricted-imports': ['error', { paths: [AXIOS_RESTRICTION] }]
    }
  },
  {
    files: [
      'src/components/**/*.{ts,tsx}',
      'src/app/**/*.{ts,tsx}',
      'src/hooks/**/*.{ts,tsx}'
    ],
    ignores: TEST_FILES,
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [AXIOS_RESTRICTION, GETAPI_RESTRICTION] }
      ]
    }
  }
];

module.exports = {
  layerGuardConfigs,
  AXIOS_RESTRICTION,
  GETAPI_RESTRICTION,
  TEST_FILES
};
