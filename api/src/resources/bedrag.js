// Reads an amount as the citizen typed it on screen 2b (contract `NieuweLijfrente`): a Dutch
// euro amount with a decimal comma and, optionally, a euro sign and dots between groups of
// three digits. This is input handling, not a rule: the result is the amount the citizen
// meant, in whole cents, so the resource can add and compare without floating-point noise.
//
//   '5000', '5000,50', '5.000,50', '€ 5.000', '€5.000', ' 5000 '   → read
//   'abc', '5.0.0', '5,000.50', '-5000', '5000,505', '5 000'        → not an amount
//   '', '   ', '€', absent                                           → empty
//
// Open input-sanity choices for the owner (Task 11 review, M2); none is a tax rule, and the
// behaviour stays as it is until the owner decides:
//   (a) the common Dutch forms '€ 5.000,-' and '5 000' are rejected as not an amount;
//   (b) there is no upper bound: '9007199254740,99' is read, so absurd amounts reach the
//       decision and ten of them bring a cent sum near Number.MAX_SAFE_INTEGER;
//   (c) '0' is read, so a lijfrente of € 0 can be added.

// The contract's maxLength for every amount field.
const MAX_LENGTE = 20;

// Optional euro sign with optional spaces, then digits (dots only between groups of three), then
// an optional decimal comma with one or two digits. `\s` includes the no-break space.
const BEDRAG = /^(?:€\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/**
 * @param {unknown} tekst the value as sent
 * @returns {{ centen: number } | { fout: 'leeg' | 'ongeldig' }}
 */
export function leesBedrag(tekst) {
  if (tekst === undefined || tekst === null) return { fout: 'leeg' };
  if (typeof tekst !== 'string' || tekst.length > MAX_LENGTE) return { fout: 'ongeldig' };
  const kaal = tekst.trim();
  if (kaal === '' || /^€\s*$/.test(kaal)) return { fout: 'leeg' };
  const delen = BEDRAG.exec(kaal);
  if (!delen) return { fout: 'ongeldig' };
  const [, euros, decimalen = ''] = delen;
  const centen = Number(euros.replaceAll('.', '')) * 100 + Number(decimalen.padEnd(2, '0'));
  if (!Number.isSafeInteger(centen)) return { fout: 'ongeldig' };
  return { centen };
}
