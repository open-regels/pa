// The Functions host loads every file `main` names. A pattern such as src/functions/*.js also
// matches the test files, which import vitest; the deploy prunes dev dependencies, so the host
// fails to load and every /api path answers 404. `main` therefore names one entry file.
import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

describe('the Functions entry', () => {
  it('is one existing file, not a pattern', () => {
    expect(pkg.main).not.toMatch(/[*?[\]{}]/);
    expect(existsSync(new URL(`../${pkg.main}`, import.meta.url))).toBe(true);
  });

  it('is not a test file', () => {
    expect(pkg.main).not.toMatch(/\.test\.js$/);
  });
});
