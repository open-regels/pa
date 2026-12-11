import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { socialMetaPlugin } from './socialMetaPlugin.js';

const INDEX = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const PRODUCT = 'Persoonlijke Assistent';

const tagsVoor = (siteUrl) => {
  const { html, tags } = socialMetaPlugin(siteUrl).transformIndexHtml(INDEX);
  expect(html).toBe(INDEX);
  return tags;
};

// The content of the one meta tag with this property or name.
const waarde = (tags, sleutel) => {
  const gevonden = tags.filter(({ attrs }) => attrs.property === sleutel || attrs.name === sleutel);
  expect(gevonden, sleutel).toHaveLength(1);
  return gevonden[0].attrs.content;
};

const ALLE = [
  'description',
  'theme-color',
  'og:type',
  'og:locale',
  'og:site_name',
  'og:title',
  'og:description',
  'og:url',
  'og:image',
  'og:image:width',
  'og:image:height',
  'og:image:type',
  'og:image:alt',
  'twitter:card',
  'twitter:title',
  'twitter:description',
  'twitter:image',
  'twitter:image:alt',
];

// The PNG's width and height, from its IHDR chunk.
const afmetingen = (naam) => {
  const png = readFileSync(new URL(`../public/${naam}`, import.meta.url));
  expect(png.subarray(1, 4).toString('ascii'), naam).toBe('PNG');
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

describe('socialMetaPlugin', () => {
  it('gives acceptance its own card, URL and marked title', () => {
    const tags = tagsVoor('https://acc.pa.open-regels.nl');

    expect(waarde(tags, 'og:image')).toBe('https://acc.pa.open-regels.nl/og-image-acc.png');
    expect(waarde(tags, 'og:url')).toBe('https://acc.pa.open-regels.nl/');
    expect(waarde(tags, 'og:title')).toBe(`ACC - ${PRODUCT}`);
  });

  it('gives the stable release its card and an unmarked title, trailing slash or not', () => {
    const tags = tagsVoor('https://pa.open-regels.nl/');

    expect(waarde(tags, 'og:image')).toBe('https://pa.open-regels.nl/og-image-stable.png');
    expect(waarde(tags, 'og:url')).toBe('https://pa.open-regels.nl/');
    expect(waarde(tags, 'og:title')).toBe(PRODUCT);
  });

  it('falls back to the stable URL and card in a local build', () => {
    const tags = tagsVoor(undefined);

    expect(waarde(tags, 'og:image')).toBe('https://pa.open-regels.nl/og-image-stable.png');
    expect(waarde(tags, 'og:url')).toBe('https://pa.open-regels.nl/');
    expect(waarde(tags, 'og:title')).toBe(PRODUCT);
  });

  it('injects every tag once into the head, with the twitter values equal to og', () => {
    const tags = tagsVoor('https://acc.pa.open-regels.nl');

    expect(tags).toHaveLength(ALLE.length);
    for (const sleutel of ALLE) waarde(tags, sleutel);
    expect(tags.every((tag) => tag.tag === 'meta' && tag.injectTo === 'head')).toBe(true);
    for (const deel of ['title', 'description', 'image', 'image:alt']) {
      expect(waarde(tags, `twitter:${deel}`)).toBe(waarde(tags, `og:${deel}`));
    }
    expect(waarde(tags, 'description')).toBe(waarde(tags, 'og:description'));
  });

  it('points at two cards in public/ that are 1200 × 630', () => {
    expect(afmetingen('og-image-acc.png')).toEqual([1200, 630]);
    expect(afmetingen('og-image-stable.png')).toEqual([1200, 630]);
  });
});
