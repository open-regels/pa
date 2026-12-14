// The browser tab title, marked on the acceptance site so it cannot be mistaken for the stable
// release (owner's decision of 10 December 2026, WCAG 2.4.2): `[Paginatitel] - ACC - Persoonlijke
// Assistent` in the acceptance build, `[Paginatitel] - Persoonlijke Assistent` otherwise; without
// a page title, `ACC - Persoonlijke Assistent` or `Persoonlijke Assistent`. As in LVG, the marker
// comes from the build: each deploy workflow sets VITE_SITE_URL to its site, and a build whose
// site's host starts with `acc.` is marked, on whatever host it is served.

export const PRODUCT = 'Persoonlijke Assistent';

/** The site a build without VITE_SITE_URL stands for: the stable release (as LVG). */
export const FALLBACK_SITE_URL = 'https://pa.open-regels.nl';

/** This build's site: VITE_SITE_URL, or the stable release without it. Read at call time. */
export function getSiteUrl(): string {
  const url = (import.meta.env.VITE_SITE_URL ?? '').trim();
  return url || FALLBACK_SITE_URL;
}

/** The host of a URL, without scheme, path or trailing slash. */
export function getSiteHost(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '');
}

/**
 * The title for a build's site URL, with or without a page title. Takes the raw VITE_SITE_URL
 * value, because vite.config.js calls it at build time, outside import.meta.env.
 */
export function getPageTitle(rawSiteUrl: string | undefined, paginatitel?: string): string {
  const acc = getSiteHost(rawSiteUrl ?? '').startsWith('acc.');
  const delen = [paginatitel, acc ? 'ACC' : undefined, PRODUCT];
  return delen.filter((deel) => deel !== undefined && deel !== '').join(' - ');
}

/** A page's document title, for this build. Read at call time, so tests can stub it. */
export function getDocumentTitle(paginatitel?: string): string {
  return getPageTitle(import.meta.env.VITE_SITE_URL, paginatitel);
}

/** index.html with its `<title>` replaced by the title for the build's site URL. */
export function markeerIndexTitel(html: string, rawSiteUrl: string | undefined): string {
  return html.replace(/<title>[^<]*<\/title>/, `<title>${getPageTitle(rawSiteUrl)}</title>`);
}
