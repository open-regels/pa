import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  FALLBACK_SITE_URL,
  getDocumentTitle,
  getPageTitle,
  getSiteHost,
  getSiteUrl,
  markeerIndexTitel,
} from './siteInfo';

const ACC = 'https://acc.pa.open-regels.nl';
const STABIEL = 'https://pa.open-regels.nl';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getPageTitle', () => {
  it('marks the acceptance build, with and without a page title', () => {
    expect(getPageTitle(ACC, 'Uw belastingprognose')).toBe(
      'Uw belastingprognose - ACC - Persoonlijke Assistent'
    );
    expect(getPageTitle(`${ACC}/`)).toBe('ACC - Persoonlijke Assistent');
  });

  it('leaves the stable release unmarked, with and without a page title', () => {
    expect(getPageTitle(STABIEL, 'Uw belastingprognose')).toBe(
      'Uw belastingprognose - Persoonlijke Assistent'
    );
    expect(getPageTitle(STABIEL)).toBe('Persoonlijke Assistent');
  });

  it('leaves a build without a site URL unmarked (no LOCAL marker)', () => {
    expect(getPageTitle(undefined, 'Mijn account')).toBe('Mijn account - Persoonlijke Assistent');
    expect(getPageTitle('  ')).toBe('Persoonlijke Assistent');
  });
});

describe('getDocumentTitle', () => {
  it.each([
    [ACC, 'Uw belastingprognose - ACC - Persoonlijke Assistent', 'ACC - Persoonlijke Assistent'],
    [STABIEL, 'Uw belastingprognose - Persoonlijke Assistent', 'Persoonlijke Assistent'],
    [undefined, 'Uw belastingprognose - Persoonlijke Assistent', 'Persoonlijke Assistent'],
  ])('reads VITE_SITE_URL %s at call time', (url, metTitel, zonderTitel) => {
    vi.stubEnv('VITE_SITE_URL', url);

    expect(getDocumentTitle('Uw belastingprognose')).toBe(metTitel);
    expect(getDocumentTitle()).toBe(zonderTitel);
  });
});

describe('markeerIndexTitel', () => {
  const INDEX = '<head><title>Persoonlijke Assistent</title></head>';

  it('marks the title of index.html in the acceptance build only', () => {
    expect(markeerIndexTitel(INDEX, ACC)).toBe(
      '<head><title>ACC - Persoonlijke Assistent</title></head>'
    );
    expect(markeerIndexTitel(INDEX, STABIEL)).toBe(INDEX);
    expect(markeerIndexTitel(INDEX, undefined)).toBe(INDEX);
  });
});

describe('getSiteUrl', () => {
  it('uses VITE_SITE_URL when set', () => {
    vi.stubEnv('VITE_SITE_URL', ACC);
    expect(getSiteUrl()).toBe(ACC);
  });

  it('falls back to the stable release when unset or blank', () => {
    vi.stubEnv('VITE_SITE_URL', '  ');
    expect(getSiteUrl()).toBe(STABIEL);
    vi.stubEnv('VITE_SITE_URL', undefined);
    expect(getSiteUrl()).toBe(STABIEL);
  });
});

describe('getSiteHost', () => {
  it('reduces a URL to its host', () => {
    expect(getSiteHost('https://acc.pa.open-regels.nl/')).toBe('acc.pa.open-regels.nl');
    expect(getSiteHost(' https://pa.open-regels.nl/uitleg?x=1 ')).toBe('pa.open-regels.nl');
    expect(getSiteHost('')).toBe('');
  });
});

describe('FALLBACK_SITE_URL', () => {
  it('is the stable release, unmarked', () => {
    expect(FALLBACK_SITE_URL).toBe(STABIEL);
    expect(getPageTitle(FALLBACK_SITE_URL)).toBe('Persoonlijke Assistent');
  });
});
