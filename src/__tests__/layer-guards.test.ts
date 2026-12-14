import type { Linter } from 'eslint';
import { Linter as LinterClass } from 'eslint';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const guards: {
  layerGuardConfigs: Linter.Config[];
} = require('../../eslint-layer-guards.cjs');
const parser: Linter.Parser = require('@typescript-eslint/parser');
const linter = new LinterClass({ configType: 'flat' });

/**
 * Lints a source snippet with the layer guard configs.
 *
 * @param code - Source text to lint.
 * @param filename - Virtual filename used to resolve `files` and `ignores`.
 * @returns Restricted-import messages reported for the snippet.
 */
function lintRestricted(code: string, filename: string): Linter.LintMessage[] {
  const messages = linter.verify(
    code,
    [
      {
        files: ['**/*.{ts,tsx}'],
        languageOptions: { parser }
      },
      ...guards.layerGuardConfigs
    ],
    filename
  );

  return messages.filter(message => message.ruleId === 'no-restricted-imports');
}

describe('axios layer guard', () => {
  it('flags default and type-only axios imports in a non-allowlisted file', () => {
    const valueImport = lintRestricted(
      "import axios from 'axios';\nexport const client = axios;",
      'src/services/clinic.tsx'
    );
    const typeImport = lintRestricted(
      "import type { AxiosInstance } from 'axios';\nexport type Client = AxiosInstance;",
      'src/services/clinic.tsx'
    );

    expect(valueImport).toHaveLength(1);
    expect(typeImport).toHaveLength(1);
  });

  it('allows axios imports in owner files', () => {
    const code = "import axios from 'axios';\nexport const client = axios;";

    expect(lintRestricted(code, 'src/services/api.tsx')).toEqual([]);
    expect(lintRestricted(code, 'src/services/api-error.ts')).toEqual([]);
  });

  it('allows axios imports in test files', () => {
    const code = "import axios from 'axios';\nexport const client = axios;";

    expect(lintRestricted(code, 'src/services/__tests__/sample.ts')).toEqual(
      []
    );
    expect(lintRestricted(code, 'src/services/sample.test.ts')).toEqual([]);
    expect(lintRestricted(code, 'src/services/sample.test.tsx')).toEqual([]);
  });

  it('flags axios imports in migrated modules', () => {
    const code = "import axios from 'axios';\nexport const client = axios;";

    expect(
      lintRestricted(code, 'src/services/api/party-search.ts')
    ).not.toEqual([]);
    expect(lintRestricted(code, 'src/services/api/directory.ts')).not.toEqual(
      []
    );
  });

  it('flags axios imports in every non-owner non-test src file', () => {
    const code = "import axios from 'axios';\nexport const client = axios;";

    expect(lintRestricted(code, 'src/services/admin-api.ts')).not.toEqual([]);
    expect(lintRestricted(code, 'src/services/api/cities.tsx')).not.toEqual([]);
    expect(
      lintRestricted(code, 'src/app/research/organization-transaction.ts')
    ).not.toEqual([]);
    expect(lintRestricted(code, 'src/components/sample.tsx')).not.toEqual([]);
    expect(lintRestricted(code, 'src/hooks/useSample.ts')).not.toEqual([]);
  });
});

describe('getAPI layer guard', () => {
  const code =
    "import { getAPI } from '@/services/api';\nexport const client = getAPI();";

  it('flags getAPI imports in components, app and hooks', () => {
    expect(lintRestricted(code, 'src/components/sample.tsx')).not.toEqual([]);
    expect(lintRestricted(code, 'src/app/sample.ts')).not.toEqual([]);
    expect(lintRestricted(code, 'src/hooks/useSample.ts')).not.toEqual([]);
  });

  it('does not flag getAPI imports in tests or services', () => {
    expect(lintRestricted(code, 'src/components/__tests__/sample.tsx')).toEqual(
      []
    );
    expect(lintRestricted(code, 'src/app/sample.test.ts')).toEqual([]);
    expect(lintRestricted(code, 'src/services/sample.ts')).toEqual([]);
  });

  it('allows type-only ApiClient imports in component files', () => {
    const typeCode =
      "import type { ApiClient } from '@/services/api';\nexport type Client = ApiClient;";

    expect(lintRestricted(typeCode, 'src/components/sample.tsx')).toEqual([]);
  });
});
