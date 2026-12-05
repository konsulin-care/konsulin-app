/**
 * Custom `no-restricted-syntax` guards shared by the ESLint flat config.
 *
 * The selector groups are kept in one module so tests can run them through the
 * ESLint `Linter` API without loading the full project config.
 *
 * Existing violations are ratcheted through `eslint-suppressions.json`. That
 * file is the untranslated-copy ledger: it may only shrink. Once a displayed
 * string is translated, run `npx eslint src --prune-suppressions` to remove
 * its stale entry.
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
 *
 * Mirrors `RAW_COLOR_PATTERNS` in
 * `src/styles/__tests__/raw-color-scan.ts` so the lint rules and the
 * stylesheet scan agree on the guarded forms.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const RAW_COLOR_SELECTORS = [
  ...classGuard(
    String.raw`/#[0-9a-fA-F]{6}\b/`,
    'raw six-digit hex colour; use a design token'
  ),
  ...classGuard(
    String.raw`/text-\[1[01]px\]/`,
    'raw 10px/11px text size; use a token text utility'
  ),
  ...classGuard(
    String.raw`/var\(--(secondary|soft-gray|muted|primary|border)\)/`,
    'legacy CSS variable; use a design token'
  ),
  ...classGuard(
    String.raw`/\b(text|bg|border)-(gray|slate)-\d{2,3}\b/`,
    'neutral gray/slate utility; use a design token'
  ),
  ...classGuard(
    String.raw`/\bbg-white\b/`,
    'bg-white is not a token; use bg-surface or bg-background'
  ),
  ...classGuard(
    String.raw`/\btext-black\b/`,
    'text-black is not a token; use text-foreground'
  ),
  ...classGuard(
    String.raw`/\btext-teal-\d{2,3}\b/`,
    'raw teal utility; use the turquoise tokens'
  ),
  ...classGuard(
    String.raw`/\btext-secondary(?![\w-])/`,
    'text-secondary is not a token; use text-secondary-foreground'
  ),
  ...classGuard(
    String.raw`/\b(text|bg|border)-(red|amber|green|blue)-\d{2,3}\b/`,
    'raw status colour utility; use the status tokens'
  ),
  ...classGuard(
    String.raw`/\b(?:text|bg|border|ring|from|to|via|fill|stroke|outline|divide|placeholder)-(?:primary|secondary|accent|card|popover|muted|border|input|foreground|background|danger|warning|success|destructive|turquoise)-(?:50|100|200|300|400|500|600|700|800|900|950)\b/`,
    'numbered utility on a token family with no numeric scale'
  )
];

/**
 * Raw JSX text children and child string literals that are displayed copy and
 * must be translated. `ignoreProps` is on because eslint-plugin-react 7.37.5
 * has no per-attribute switch and would otherwise flag every literal
 * attribute; displayed attributes stay guarded by LITERAL_SELECTORS instead.
 *
 * @type {Array<[string, unknown[]]>}
 */
const JSX_TEXT = [
  [
    'react/jsx-no-literals',
    [
      'error',
      {
        noStrings: true,
        ignoreProps: true,
        noAttributeStrings: false,
        allowedStrings: [
          ':', '-', '(', ')', '/', '%', 'min', 'km',
          '\u2022', '\u00b7', '\u00d7', '*', '+', '\u2192'
        ]
      }
    ]
  ],
  [
    'no-restricted-syntax',
    [
      'error',
      {
        selector:
          'JSXExpressionContainer > Literal[raw=/^[\'\"]/]:not([value=/^\\s+$/])',
        message: 'Translate this child with t()'
      }
    ]
  ]
];

/**
 * Rule entries from the JSX_TEXT group, except the restricted-syntax rule
 * whose selectors are merged with the other groups.
 *
 * @type {Record<string, unknown[]>}
 */
const JSX_TEXT_RULES = Object.fromEntries(
  JSX_TEXT.filter(([ruleName]) => ruleName !== 'no-restricted-syntax')
);

/**
 * Restricted-syntax selectors declared by the JSX_TEXT group.
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const JSX_TEXT_SELECTORS = JSX_TEXT.filter(
  ([ruleName]) => ruleName === 'no-restricted-syntax'
).flatMap(([, config]) => config.slice(1));

/**
 * Attributes whose literal values are displayed to the user and must go
 * through a translation call.
 *
 * @type {string}
 */
const ATTRS = 'placeholder|title|aria-label|alt|label|ctaLabel|subtitle|description';

/**
 * Guard that keeps displayed strings in translation calls instead of raw JSX
 * attribute values or toast arguments. JSX text children are guarded by the
 * JSX_TEXT group below.
 *
 * When a suppressed violation is fixed locally, run
 * `npx eslint src --prune-suppressions` to drop the stale entry from
 * `eslint-suppressions.json` (the untranslated-copy ledger, which may only
 * shrink).
 *
 * @type {Array<{ selector: string, message: string }>}
 */
const LITERAL_SELECTORS = [
  {
    selector: `JSXAttribute[name.name=/^(${ATTRS})$/] > Literal`,
    message: 'Translate this attribute with t()'
  },
  {
    selector: "CallExpression[callee.name='toast'][arguments.0.type='Literal']",
    message: 'Translate toast text with t()'
  },
  {
    selector:
      "CallExpression[callee.object.name='toast'][arguments.0.type='Literal']",
    message: 'Translate toast text with t()'
  },
  {
    selector:
      "CallExpression[callee.name='toast'][arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0]",
    message: 'Translate toast text with t()'
  },
  {
    selector:
      "CallExpression[callee.object.name='toast'][arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0]",
    message: 'Translate toast text with t()'
  }
];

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
      'no-restricted-syntax': [
        'error',
        ...ALL_SELECTORS,
        ...JSX_TEXT_SELECTORS
      ],
      ...JSX_TEXT_RULES
    }
  },
  {
    files: ['src/app/admin/**/*.{ts,tsx}', 'src/components/admin/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...SELECTORS_WITHOUT_LITERALS],
      'react/jsx-no-literals': 'off'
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
  LEGACY_CLASS_SELECTORS,
  JSX_TEXT,
  JSX_TEXT_SELECTORS
};
