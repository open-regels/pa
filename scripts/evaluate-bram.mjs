// evaluate-bram.mjs: evaluates pa_prognose_2026 for Bram after the walkthrough (the mock
// scenario `bram` with his lijfrente added and the list confirmed: the spec's "Mock data") on
// one Operaton engine, prints the figures of scenarios A, B and C, and checks them against the
// spec's expected outcome. Shared by scripts/evaluate-dmn-local.sh and
// scripts/deploy-dmn-public.sh --evaluate (Part 4 final review M7).
//
// Expected (spec): A: EUR 10.635,49 to pay. B at the SVB: EUR 519,88 more a month, EUR 8.555,97
// to pay. C: 4 terms: 3 x EUR 2.658,87 and EUR 2.658,88; nothing left to pay (NIHIL).
//
// The inputs come from the API's own code (verzamelGegevens and toVariables), so what is
// evaluated is what the API would send. The decision is the newest one on the engine with the
// version tag of the current version in the recorded list (api/src/regels/opgenomen.js). It only
// reads: it deploys and changes nothing.
//
// Usage: node scripts/evaluate-bram.mjs <engine-rest base URL> [--with-credentials]
//   --with-credentials  send OPERATON_USER and OPERATON_PASSWORD (local engine only; the
//                       calling script checks the origin). Without it, no credentials are sent.
// Exit: 0 the figures match the spec; 1 the evaluation failed or a figure differs; 2 usage.
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const load = (pad) => import(pathToFileURL(join(ROOT, pad)).href);

const [baseUrl, vlag, ...rest] = process.argv.slice(2);
if (!baseUrl || rest.length > 0 || (vlag !== undefined && vlag !== '--with-credentials')) {
  console.error(
    'usage: node scripts/evaluate-bram.mjs <engine-rest base URL> [--with-credentials]'
  );
  process.exit(2);
}

const DECISION_KEY = 'pa_prognose_2026';

// The spec's figures for Bram after the walkthrough (spec, "Mock data").
const VERWACHT = {
  A: { saldo: 10635.49, soort: 'BIJBETALEN' },
  B: { extraInhoudingPerMaand: 519.88, saldo: 8555.97, soort: 'BIJBETALEN' },
  C: {
    voorlopigeAanslag: 10635.49,
    termijnen: 4,
    termijnbedrag: 2658.87,
    laatsteTermijn: 2658.88,
    saldo: 0,
    soort: 'NIHIL',
  },
};

const { verzamelGegevens } = await load('api/src/sources/gegevens.js');
const { toVariables } = await load('api/src/operaton/invoer.js');
const { OPGENOMEN } = await load('api/src/regels/opgenomen.js');
const { nummer } = OPGENOMEN.find((versie) => versie.huidig);

// Bram adds his lijfrente as in the walkthrough (spec, "Mock data"; the addInkomsten request
// example): 3.350 received, 1.650 expected, EUR 598,00 LH and EUR 162,48 Zvw withheld, no
// loonheffingskorting. As addInkomsten stores it: from 1 January, no end date, no special
// payments (D07, D08, D13).
const sandbox = {
  lijfrentes: [
    {
      bronId: 'b-9fwd',
      naam: 'Lijfrente — Verzekeraar Zekerheid',
      uitvoerder: 'Verzekeraar Zekerheid',
      type: 'LIJFRENTE',
      lhkStatus: 'NEE',
      ingangsdatum: '2026-01-01',
      einddatum: null,
      bijzondereUitkeringen: 0,
      brutoGerealiseerd: 3350,
      brutoVerwacht: 1650,
      ingehoudenLh: 598,
      ingehoudenZvw: 162.48,
    },
  ],
  compleetBevestigd: true,
  lhkAntwoorden: {},
};
const variables = toVariables(await verzamelGegevens('bram', sandbox));

const headers = { 'Content-Type': 'application/json' };
if (vlag === '--with-credentials') {
  const inlog = `${process.env.OPERATON_USER ?? 'demo'}:${process.env.OPERATON_PASSWORD ?? 'demo'}`;
  headers.Authorization = `Basic ${Buffer.from(inlog).toString('base64')}`;
}

const zoek = new URLSearchParams({
  key: DECISION_KEY,
  versionTag: nummer,
  sortBy: 'version',
  sortOrder: 'desc',
  maxResults: '1',
});
const gevonden = await fetch(`${baseUrl}/decision-definition?${zoek}`, {
  headers: { ...headers, Accept: 'application/json' },
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
});
if (!gevonden.ok) {
  console.error(`evaluate-bram: reading version ${nummer} failed, HTTP ${gevonden.status}.`);
  process.exit(1);
}
const [definitie] = await gevonden.json();
if (!definitie) {
  console.error(`evaluate-bram: version ${nummer} of ${DECISION_KEY} is not on the engine.`);
  process.exit(1);
}
console.log(`Version ${nummer}: definition id ${definitie.id}`);

const evaluatie = `${baseUrl}/decision-definition/${encodeURIComponent(definitie.id)}/evaluate`;
const response = await fetch(evaluatie, {
  method: 'POST',
  headers,
  body: JSON.stringify({ variables }),
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
});
if (!response.ok) {
  console.error(`evaluate-bram: evaluation failed, HTTP ${response.status}:`);
  console.error((await response.text()).slice(0, 2000));
  process.exit(1);
}
const results = await response.json();
const uitkomst = Object.values(results[0] ?? {})[0]?.value;
if (results.length !== 1 || !uitkomst?.scenarios) {
  console.error('evaluate-bram: the result has no scenarios A, B and C.');
  process.exit(1);
}

const show = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v));
for (const naam of ['A', 'B', 'C']) {
  console.log(`Scenario ${naam}`);
  for (const [veld, waarde] of Object.entries(uitkomst.scenarios[naam] ?? {})) {
    console.log(`  ${veld.padEnd(24)} ${show(waarde)}`);
  }
}
console.log(`F12 status: ${uitkomst.F12?.status}`);

const verschillen = [];
for (const [naam, velden] of Object.entries(VERWACHT)) {
  for (const [veld, verwacht] of Object.entries(velden)) {
    const gekregen = uitkomst.scenarios[naam]?.[veld];
    if (gekregen !== verwacht)
      verschillen.push(`${naam}.${veld}: ${show(gekregen)}, spec ${verwacht}`);
  }
}
if (verschillen.length > 0) {
  console.error('evaluate-bram: the figures differ from the spec:');
  for (const verschil of verschillen) console.error(`  ${verschil}`);
  process.exit(1);
}
console.log('The figures of A, B and C match the spec.');
