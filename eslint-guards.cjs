/**
 * Custom `no-restricted-syntax` guards shared by the ESLint flat config.
 *
 * The selector groups are kept in one module so tests can run them through the
 * ESLint `Linter` API without loading the full project config.
 */

/**
 * Builds the pair of selectors that flag a class token in both plain string
 * literals and untagged template literals.
 *
 * @param {string} re - Esquery regex literal, including its `/` delimiters.
 * @param {string} message - Rule message naming the token to use instead.
 * @returns {Array<{ selector: string, message: string }>} Selector entries.
 */
const classGuard = (re, message) => [
  { selector: `Literal[value=${re}]`, message },
  { selector: `TemplateElement[value.raw=${re}]`, message }
];

/**
 * Source-grep guards migrated from the removed source-scanning tests.
 * Filled in by T10.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const SOURCE_SELECTORS = [];

/**
 * Raw colour and off-scale utility guards.
 * Filled in by T12.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const RAW_COLOR_SELECTORS = [];

/**
 * Guard that keeps displayed strings in translation calls instead of raw JSX
 * text. The literal detector itself is filled in by T18.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const LITERAL_SELECTORS = [];

/**
 * Legacy Tailwind class names that no longer map to a design token.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const LEGACY_CLASS_SELECTORS = [
  ...classGuard(
    String.raw`/(?<![\w-])text-muted(?![\w-])/`,
    'text-muted maps to charcoal-100; use text-muted-foreground'
  ),
  ...classGuard(
    String.raw`/(?<![\w-])(?:[\w-]+:)*(?:bg|border|text|ring)-softGray(?![\w-])/`,
    'softGray token does not exist; use muted tokens'
  ),
  ...classGuard(
    String.raw`/(?:^|\s)dark:/`,
    'dark mode was removed; drop dark: variants'
  )
];

/**
 * Every group applied to ordinary source files.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const ALL_SELECTORS = [
  ...SOURCE_SELECTORS,
  ...RAW_COLOR_SELECTORS,
  ...LITERAL_SELECTORS,
  ...LEGACY_CLASS_SELECTORS
];

/**
 * Every group except the translation literal guard, for admin surfaces.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const SELECTORS_WITHOUT_LITERALS = [
  ...SOURCE_SELECTORS,
  ...RAW_COLOR_SELECTORS,
  ...LEGACY_CLASS_SELECTORS
];

/**
 * Every group except the raw colour guard, for the token palette allowlist.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const SELECTORS_WITHOUT_RAW_COLORS = [
  ...SOURCE_SELECTORS,
  ...LITERAL_SELECTORS,
  ...LEGACY_CLASS_SELECTORS
];

/**
 * Files that legitimately define raw colour values or derive token colours.
 * Kept in sync with the former raw colour guard allowlist.
 *
 * @type {string[]}
 */
const RAW_COLOR_ALLOWLIST = [
  'src/styles/tokens.ts',
  'src/utils/location-color.ts',
  'src/utils/gradientAvatar.ts'
];

/**
 * Flat-config objects appended last so they replace any earlier
 * `no-restricted-syntax` options rather than merging with them.
 *
 * @type {import('eslint').Linter.Config[]}
 */
const guardConfigs = [
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...ALL_SELECTORS]
    }
  },
  {
    files: ['src/app/admin/**/*.{ts,tsx}', 'src/components/admin/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...SELECTORS_WITHOUT_LITERALS]
    }
  },
  {
    files: RAW_COLOR_ALLOWLIST,
    rules: {
      'no-restricted-syntax': ['error', ...SELECTORS_WITHOUT_RAW_COLORS]
    }
  }
];

module.exports = {
  guardConfigs,
  SOURCE_SELECTORS,
  RAW_COLOR_SELECTORS,
  LITERAL_SELECTORS,
  LEGACY_CLASS_SELECTORS
};
