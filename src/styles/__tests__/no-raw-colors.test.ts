import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { scanStylesheet } from './raw-color-scan';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = resolve(__dirname, '../../..');

describe('stylesheet token guard', () => {
  const readRepoFile = (relativePath: string): string =>
    readFileSync(resolve(repoRoot, relativePath), 'utf8');

  it('flags six-digit hex and legacy var reads in stylesheet text', () => {
    const findings = scanStylesheet(
      'color: #2c2f35; background: var(--primary); #fff; var(--color-border);'
    );

    expect(findings.map(finding => finding.match)).toEqual([
      '#2c2f35',
      'var(--primary)'
    ]);
    expect(findings.map(finding => finding.pattern)).toEqual([
      'six-digit-hex',
      'legacy-css-var'
    ]);
  });

  it('removes legacy aliases and legacy var reads from globals.css', () => {
    const globals = readRepoFile('src/styles/globals.css');

    expect(globals).not.toMatch(
      /--(primary|secondary|soft-gray|muted|border):/
    );
    expect(
      scanStylesheet(globals).filter(
        finding => finding.pattern === 'legacy-css-var'
      )
    ).toEqual([]);
  });
});
