import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

// Force UTC for deterministic timezone-dependent tests
process.env.TZ = 'UTC';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** .ts tests that need a DOM (renderHook, window, localStorage, document). */
const DOM_TS_TESTS = [
  'src/**/use*.test.ts',
  'src/**/hooks/**/*.test.ts',
  'src/__tests__/setup.test.ts',
  'src/components/soap-report/__tests__/soap-form.test.ts',
  'src/lib/admin/__tests__/session.test.ts',
  'src/lib/__tests__/connectivity.test.ts',
  'src/lib/__tests__/injectCardStyles.test.ts',
  'src/lib/__tests__/locale.test.ts',
  'src/lib/__tests__/pwa-install.test.ts',
  'src/services/api/__tests__/researcher.test.ts',
  'src/services/api/__tests__/research-prefetch.test.ts',
  'src/services/__tests__/anonymous-session.test.ts',
  'src/utils/calendar/__tests__/open.test.ts',
  'src/utils/redirect-guard.test.ts',
  'src/utils/__tests__/consent.test.ts',
  'src/utils/__tests__/practitioner-ownership.test.ts',
  'src/utils/__tests__/redirect-intent.test.ts'
];

const EXCLUDE = [...configDefaults.exclude, 'out/**', '.next/**'];

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  test: {
    globals: true,
    exclude: EXCLUDE,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/**/*.test.ts', 'public/**/*.test.ts'],
          exclude: [...EXCLUDE, ...DOM_TS_TESTS]
        }
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['./src/__tests__/setup.ts'],
          include: ['src/**/*.test.tsx', ...DOM_TS_TESTS],
          testTimeout: 20_000
        }
      }
    ]
  }
});
