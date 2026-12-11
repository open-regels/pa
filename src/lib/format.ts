// Formatting only, with Intl in nl-NL. Never rounds to another precision, adds, compares
// amounts with each other or converts: the API delivers final values.

const euro = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  trailingZeroDisplay: 'stripIfInteger',
  signDisplay: 'never',
});

// Always with cents, for amounts written in cents throughout, such as a breakdown table.
const euroInCenten = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'never',
});

// The API's dates are calendar dates (YYYY-MM-DD); UTC keeps them on the same day.
const datum = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

// A minus sign (U+2212) and a no-break space before the euro sign, as the design writes a
// deduction: `− € 1.466,12`. Intl in nl-NL would write `€ -1.466,12`. The formatters never write
// a sign themselves (`signDisplay: 'never'`), so a negative zero from JSON reads `€ 0,00`.
const MIN = '\u2212\u00a0';

/**
 * An amount in euros: `€ 12.994,16`, a whole amount as `€ 55.000`, a negative one as
 * `− € 1.466,12`. With `{ centen: true }` always with cents (`€ 2.425,00`, `€ 0,00`): which
 * amounts are written that way is the page's choice. Zero is written without a sign.
 */
export function formatBedrag(bedrag: number, opties: { centen?: boolean } = {}): string {
  const opmaak = opties.centen ? euroInCenten : euro;
  return bedrag < 0 ? `${MIN}${opmaak.format(-bedrag)}` : opmaak.format(bedrag);
}

/** A calendar date in words: `31 augustus 2026`. */
export const formatDatum = (iso: string): string => datum.format(new Date(`${iso}T00:00:00Z`));

const land = new Intl.DisplayNames(['nl-NL'], { type: 'region' });

/**
 * An ISO 3166 country code as its Dutch name: `NL` as `Nederland`. A code Intl cannot read stays
 * as it is (Intl throws on a malformed one).
 */
export function formatLand(code: string): string {
  try {
    return land.of(code) ?? code;
  } catch {
    return code;
  }
}

// A number as the API sent it, without a unit: a decimal comma, every decimal kept and no
// thousands separator, so a year reads `2026` and an amount `402,55` (screen 6b's trace inputs,
// whose unit the contract does not give).
const getal = new Intl.NumberFormat('nl-NL', { useGrouping: false, maximumFractionDigits: 20 });

/** A number without a unit: `402,55`, `13850`, `2026`. */
export const formatGetal = (waarde: number): string => getal.format(waarde);

// A percentage as the API sends it (17.85 for 17,85%): Intl's `percent` unit writes the number as
// it is, where the `percent` style would multiply it by 100.
const procent = new Intl.NumberFormat('nl-NL', {
  style: 'unit',
  unit: 'percent',
  maximumFractionDigits: 20,
});

/** A percentage the API sends in percent: `17,85%`. */
export const formatProcent = (waarde: number): string => procent.format(waarde);
