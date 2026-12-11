// WCAG 1.4.3 for the status labels, from the source: the text and background tokens of each
// tone in StatusLabel.module.scss, resolved in the installed MijnOverheid light tokens. jsdom
// computes no styles, so axe cannot check contrast in the component tests; this test fails when
// a tone or a LUX token changes into a pair below 4.5:1.
/// <reference types="node" />
// Both files are read from disk: Vitest's CSS handling replaces style imports, `?raw` included
// (a class-name proxy for a module, an empty string for plain CSS).
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { TONEN } from './StatusLabel';

const tokens = readFileSync(
  new URL(
    '../../node_modules/@lux-design-system/design-tokens/dist/mijnoverheid/light/lg.css',
    import.meta.url
  ),
  'utf8'
);
const scss = readFileSync(new URL('./StatusLabel.module.scss', import.meta.url), 'utf8');

function tokenWaarde(naam: string): string {
  const match = new RegExp(`${naam}:\\s*([^;]+);`).exec(tokens);
  if (!match?.[1]) throw new Error(`Token ${naam} not found`);
  const waarde = match[1].trim();
  const alias = /^var\((--[\w-]+)\)$/.exec(waarde);
  return alias?.[1] ? tokenWaarde(alias[1]) : waarde;
}

function kleurenVan(toon: string): { tekst: string; achtergrond: string } {
  const blok = new RegExp(`\\.${toon}\\s*\\{([^}]*)\\}`).exec(scss)?.[1] ?? '';
  const tekst = /(?:^|[\s;])color:\s*var\((--[\w-]+)/.exec(blok)?.[1];
  const achtergrond = /background-color:\s*var\((--[\w-]+)/.exec(blok)?.[1];
  if (!tekst || !achtergrond) throw new Error(`Tone ${toon} has no colour pair`);
  return { tekst, achtergrond };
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

describe('StatusLabel contrast', () => {
  it('computes the WCAG ratio correctly', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    // The pair the review found too weak.
    expect(contrast('#bf880d', '#fdf6bc')).toBeCloseTo(2.83, 2);
  });

  it.each(TONEN)('the %s tone meets 4.5:1', (toon) => {
    const { tekst, achtergrond } = kleurenVan(toon);

    expect(contrast(tokenWaarde(tekst), tokenWaarde(achtergrond))).toBeGreaterThanOrEqual(4.5);
  });
});
