import type { ESLint } from 'eslint';
import { Linter } from 'eslint';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const guards: {
  guardConfigs: Linter.Config[];
} = require('../../eslint-guards.cjs');
const parser: Linter.Parser = require('@typescript-eslint/parser');
const reactPlugin: ESLint.Plugin = require('eslint-plugin-react');
const linter = new Linter({ configType: 'flat' });

/**
 * Lints a source snippet with the guard configs applied on top of a bare
 * TypeScript + JSX parser config.
 *
 * @param code - Source text to lint.
 * @param filename - Virtual filename used to resolve `files` patterns.
 * @returns The lint messages reported for the snippet.
 */
function lint(
  code: string,
  filename = 'src/components/sample.tsx'
): Linter.LintMessage[] {
  return linter.verify(
    code,
    [
      {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
          parser,
          parserOptions: { ecmaFeatures: { jsx: true } }
        },
        plugins: { react: reactPlugin }
      },
      ...guards.guardConfigs
    ],
    filename
  );
}

/**
 * Narrows messages to the custom guard rule.
 *
 * @param messages - Messages returned by the linter.
 * @returns Only the `no-restricted-syntax` findings.
 */
function guardMessages(messages: Linter.LintMessage[]): Linter.LintMessage[] {
  return messages.filter(message => message.ruleId === 'no-restricted-syntax');
}

describe('eslint suppression ledger', () => {
  it('parses to an empty object', () => {
    const ledger: unknown = JSON.parse(
      readFileSync(
        new URL('../../eslint-suppressions.json', import.meta.url),
        'utf8'
      )
    );

    expect(ledger).toEqual({});
  });
});

describe('legacy class guards', () => {
  it('flags text-muted class strings', () => {
    const messages = guardMessages(
      lint('export const Sample = () => <p className="text-muted" />;')
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain('text-muted-foreground');
  });

  it('flags bg-softGray class strings', () => {
    const messages = guardMessages(
      lint('export const Sample = () => <div className="bg-softGray" />;')
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain('muted tokens');
  });

  it('flags dark: variant class strings', () => {
    const messages = guardMessages(
      lint(
        'export const Sample = () => <div className="dark:bg-charcoal-900" />;'
      )
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain('drop dark: variants');
  });

  it('flags legacy classes inside template literals', () => {
    const messages = guardMessages(
      lint('export const Sample = () => <div className={`p-2 text-muted`} />;')
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain('text-muted-foreground');
  });

  it('allows the replacement tokens', () => {
    const messages = lint(
      'export const Sample = () => <div className="text-muted-foreground bg-muted" />;'
    );

    expect(guardMessages(messages)).toEqual([]);
  });
});

describe('translation literal guards', () => {
  it('flags literal display attributes but not translation calls', () => {
    const flagged = guardMessages(
      lint(
        "export const Sample = () => <input placeholder='Search' aria-label='Close' />;"
      )
    );

    expect(flagged).toHaveLength(2);
    expect(flagged.map(message => message.message)).toEqual([
      'Translate this attribute with t()',
      'Translate this attribute with t()'
    ]);

    const allowed = guardMessages(
      lint(
        "export const Sample = () => <input placeholder={t('search')} aria-label={t('close')} />;"
      )
    );

    expect(allowed).toEqual([]);
  });

  it('flags literal toast arguments but not translated or interpolated text', () => {
    const flagged = guardMessages(
      lint(
        "export const run = () => { toast('Saved'); toast.success('Saved'); };"
      )
    );

    expect(flagged).toHaveLength(2);
    expect(flagged[0].message).toContain('Translate toast text with t()');

    const allowed = guardMessages(
      lint(
        "export const run = (name: string) => { toast(t('saved')); toast.success(t('saved')); toast(`Hello ${name}`); toast.success(`Hello ${name}`); };"
      )
    );

    expect(allowed).toEqual([]);
  });

  it('reports nothing for literal display attributes under admin surfaces', () => {
    const messages = guardMessages(
      lint(
        "export const Sample = () => <input placeholder='Search' />;",
        'src/components/admin/sample.tsx'
      )
    );

    expect(messages).toEqual([]);
  });
});

describe('jsx text literal guards', () => {
  it('flags raw text children but not translated or expression children', () => {
    const flagged = lint(
      'export const Sample = () => <div>Browse Instruments</div>;'
    );
    const ruleIds = flagged.map(message => message.ruleId);

    expect(ruleIds).toContain('react/jsx-no-literals');
    expect(
      flagged.find(message => message.ruleId === 'react/jsx-no-literals')
        ?.message
    ).toContain('Browse Instruments');

    const allowed = lint(
      "export const Sample = () => <div>{t('key')}{messages.title}</div>;"
    );

    expect(allowed).toEqual([]);
  });

  it('flags a quoted child literal but allows punctuation text', () => {
    const flagged = guardMessages(
      lint("export const Sample = () => <span>{'Saved'}</span>;")
    );

    expect(flagged).toHaveLength(1);
    expect(flagged[0].message).toBe('Translate this child with t()');

    const allowed = lint(
      'export const Sample = () => (<div><span>\u2022</span><span>-</span><span>\u2192</span><span>/</span></div>);'
    );

    expect(allowed).toEqual([]);
  });

  it('allows a child literal that holds only whitespace', () => {
    const flagged = guardMessages(
      lint(
        "export const Sample = () => (<div><span>{' '}</span><span>{'  '}</span></div>);"
      )
    );

    expect(flagged).toEqual([]);
  });

  it('allows the min and km unit abbreviations but still flags lowercase words', () => {
    const allowed = lint(
      'export const Sample = () => (<div><span>min</span><span>km</span></div>);'
    );

    expect(allowed).toEqual([]);

    const flagged = lint(
      'export const Sample = () => <div>minutes away</div>;'
    );
    const literal = flagged.find(
      message => message.ruleId === 'react/jsx-no-literals'
    );

    expect(literal?.message).toContain('minutes away');
  });

  it('reports nothing for a bare className attribute', () => {
    const messages = lint(
      "export const Sample = () => <div className='flex' />;"
    );

    expect(messages).toEqual([]);
  });
});

describe('raw colour guards', () => {
  it('flags six-digit hex, bg-white and neutral gray class strings', () => {
    const messages = guardMessages(
      lint(
        'export const Sample = () => <div className="bg-[#13c2c2] bg-white text-gray-500" />;'
      )
    );
    const text = messages.map(message => message.message).join('\n');

    expect(messages).toHaveLength(3);
    expect(text).toContain('raw six-digit hex');
    expect(text).toContain('bg-white');
    expect(text).toContain('neutral gray/slate');
  });

  it('flags raw colours inside template literals', () => {
    const messages = guardMessages(
      lint(
        'export const Sample = () => <div className={`bg-[#13c2c2] text-[10px]`} />;'
      )
    );

    expect(messages).toHaveLength(2);
  });

  it('reports nothing for a six-digit hex literal in src/styles/tokens.ts', () => {
    const messages = guardMessages(
      lint(
        "export const TOKENS = { paper: '#FAFAF8' } as const;",
        'src/styles/tokens.ts'
      )
    );

    expect(messages).toEqual([]);
  });

  it('still flags raw colours outside the allowlist', () => {
    const messages = guardMessages(
      lint("export const Sample = { tone: '#13c2c2' };", 'src/utils/sample.ts')
    );

    expect(messages).toHaveLength(1);
  });
});
