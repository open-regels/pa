// WCAG 1.4.11 for the card's edge, from the source: the border token in ContentCard.module.scss
// against the card's and the page's white background, resolved in the installed MijnOverheid
// light tokens. jsdom computes no styles and axe checks only text contrast, so this test fails
// when the border or a LUX token changes into an edge below 3:1.
/// <reference types="node" />
// Both files are read from disk: Vitest's CSS handling replaces style imports.
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const tokens = readFileSync(
  new URL(
    '../../node_modules/@lux-design-system/design-tokens/dist/mijnoverheid/light/lg.css',
    import.meta.url
  ),
  'utf8'
);
const scss = readFileSync(new URL('./ContentCard.module.scss', import.meta.url), 'utf8');

function tokenWaarde(naam: string): string {
  const match = new RegExp(`${naam}:\\s*([^;]+);`).exec(tokens);
  if (!match?.[1]) throw new Error(`Token ${naam} not found`);
  const waarde = match[1].trim();
  const alias = /^var\((--[\w-]+)\)$/.exec(waarde);
  return alias?.[1] ? tokenWaarde(alias[1]) : waarde;
}

// Relative luminance and contrast ratio as WCAG 2.2 defines them.
function luminantie(hex: string): number {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`Not a hex colour: ${hex}`);
  const [r, g, b] = match.slice(1).map((deel) => {
    const c = parseInt(deel, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [licht, donker] = [luminantie(a), luminantie(b)].sort((x, y) => y - x) as [number, number];
  return (licht + 0.05) / (donker + 0.05);
}

describe('ContentCard edge contrast', () => {
  it('has a border whose colour meets 3:1 against the white background', () => {
    const blok = /\.kaart\s*\{([^}]*)\}/.exec(scss)?.[1] ?? '';
    const rand = /border:\s*1px solid var\((--[\w-]+)\)/.exec(blok)?.[1];
    const achtergrond = /background-color:\s*var\((--[\w-]+)\)/.exec(blok)?.[1];
    if (!rand || !achtergrond) throw new Error('The card has no border or background token');

    expect(contrast(tokenWaarde(rand), tokenWaarde(achtergrond))).toBeGreaterThanOrEqual(3);
  });
});
