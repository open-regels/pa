# DMN decisions

This directory holds the PA decisions for 2026: `pa_prognose_2026.dmn`, rules F01 to F12 of
the functional design v0.2 with parameter set 2026.2, as specified in
`docs/superpowers/specs/2026-12-09-pa-baseline-design.md` ("Decisions", "Parameter set 2026.1")
and built in plan Tasks 16 to 18. The values are those of that spec: only the number changed, on
19 December 2026, when 2026.1 became a fictional earlier version (`publications/README.md`).

The version number is the `camunda:versionTag` of the entry decision; the parameter set has the same
id. Any change to a rule or a value gets a new number. `publications/2026.2/` holds a copy of this
file, and `npm run test:api` checks that the two are the same.

The PA API evaluates the entry decision `pa_prognose_2026`
and maps its result; it applies no rule of its own.

Every decision is a FEEL literal expression that returns a context (its variable carries the
decision's name, so FEEL refers to it by name). Amounts are rounded by the decisions only: each
reported component to cents, half up; totals are sums of rounded components. A missing input
stays `null` and is never counted as 0.

## Decisions

| Rule | Decision key                      | Inputs                                      | Outputs                                                                                                                                                                                                                                                                                             |
| ---- | --------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| —    | `parameters_2026`                 | —                                           | Parameter set 2026.2 in the shape of the contract's `Spoor.parameterset`: `id`, `bevestigd` (false), `waarden` (code, waarde, eenheid, bronnen, status)                                                                                                                                             |
| F01  | `belastingplicht_en_scope`        | D03, D06 per source, belastingjaar          | `binnenScope`, `reden` (`BELASTINGJAAR_NIET_2026`, `NIET_IN_NEDERLAND`, …); null on a missing year or residence                                                                                                                                                                                     |
| F02  | `tariefgroep`                     | D02, D04, belastingjaar                     | `aowHeelJaar`, `eersteSchijfGrens` (38883, or 41123 when born before 1946), `tariefgroep`                                                                                                                                                                                                           |
| F03  | `kwalificatie_inkomstenbronnen`   | D06 per source                              | per source `box`, `arbeidsinkomen` (true only for LOON); `alleBox1`                                                                                                                                                                                                                                 |
| F09  | `voorheffingen`                   | D05–D15 per source, context                 | `bronnenNaOntdubbeling`, `vervallen` (with reason `DUBBELE_AANLEVERING`), `aannames` (estimates for a self-declared source), `totaalLh`, `totaalZvw`                                                                                                                                                |
| F04  | `belastbaar_inkomen`              | D11–D13, D17–D19, F03, F09                  | `belastbaarInkomenBox1`, `verzamelinkomen`, `bijdrageInkomenZvw`, `totaalBruto`, `alOntvangen`, `nogVerwacht`, per source `heelJaar`, `weggelaten` (missing D17–D19, left out of the sums)                                                                                                          |
| F05  | `belasting_box1`                  | F02, F04, parameters                        | `belastingEnPremies`, `belastingdeel`, `premiedeel`; null unless the AOW age all year                                                                                                                                                                                                               |
| F06  | `algemene_heffingskorting`        | F04, F02, parameters                        | `nominaal` (design §3.2)                                                                                                                                                                                                                                                                            |
| F07  | `ouderenkorting`                  | F04, F02, parameters                        | `nominaal` (design §3.3)                                                                                                                                                                                                                                                                            |
| F08  | `alleenstaandeouderenkorting`     | D21, F02, parameters                        | `nominaal` (540 only when D21 is true; null D21 gives 0 and F12 names D21)                                                                                                                                                                                                                          |
| —    | `arbeidskorting`                  | F03, F04, F02, parameters                   | `arbeidsinkomen`, `nominaal` (four bands, design §3.5)                                                                                                                                                                                                                                              |
| —    | `toepasbare_heffingskortingen`    | F05–F08, arbeidskorting, parameters         | `nominaal` and per tax and premium part (split 8,10/17,85 derived from the rate rows) the nominal and the applicable amount, never more than that part's tax (design §3.6)                                                                                                                          |
| —    | `bijdrage_zvw`                    | F04, parameters                             | `verschuldigd` = 4,85 % × min(max(0, bijdrage-inkomen before D19), 79409)                                                                                                                                                                                                                           |
| F10  | `verwacht_saldo`                  | F05, F09, credits, Zvw, D22, context        | scenarios A, B, C: `jaarheffing`, `kortingen`, `zvwVerschuldigd`, `ingehoudenLh`, `ingehoudenZvw`, `ingehouden`, `voorlopigeAanslag`, `saldo` (signed), `soort`, `saldoBedrag`; B and C extras (B: `extraInhoudingPerMaand` signed, `extraInhoudingSoort` MEER/MINDER/GEEN, `extraInhoudingBedrag`) |
| F11  | `meervoudige_loonheffingskorting` | D10 per source, after F09                   | `aantalJa`, `ja`, `onbekend` (ONBEKEND and null, never counted as NEE), `signaal` (aantalJa > 1)                                                                                                                                                                                                    |
| F12  | `berekeningsstatus`               | inputs, parameters, F01, F02, F04, F09, F10 | `status`, `redenen` (`{ code, bronId? }`), `ontbrekend` (`{ code, bronId? }`)                                                                                                                                                                                                                       |
| —    | `acties`                          | F01, F10, F11, F12                          | ordered action codes                                                                                                                                                                                                                                                                                |
| —    | `pa_prognose_2026` (entry)        | all of the above                            | the result context `Uitkomst`: `parameters`, F01–F08, `arbeidskorting`, `toepasbareKortingen`, `zvw`, F09 (A, B), `scenarios` (F10), F11, F12, `acties`, `standaardInstantie`                                                                                                                       |

F12, as the spec's D8 and the owner's decisions of 10 December 2026:

1. `NIET_BEREKENBAAR` when F01 says out of scope (that reason only), the AOW age is not reached
   all year (`AOW_NIET_HEEL_JAAR`), a required item is missing (BELASTINGJAAR, PEILDATUM,
   D02–D05; per source D06, D07, D09–D12, and D14/D15 for their realised part or, for a source
   with `herkomst: BRON`, their expected part; D14 also for a self-declared source of which
   nothing is received yet (D11 is 0), whose expected withholding F09 cannot estimate: owner,
   Part 4 final review I3), or a balance is null without such a reason
   (`UITKOMST_ONVOLLEDIG`). Under this status the entry delivers no calculated amount: F05–F09,
   the credits and Zvw are null and the scenarios keep only B's `instantie` and
   `nietMeegerekend`. The trace leaves out the rows of F04 to F10 (`api/src/rekenen/spoor.js`).
2. Otherwise `INDICATIEF` when the parameter set is not confirmed (`PARAMETERS_TE_BEVESTIGEN`),
   any source is self-declared (`BURGEROPGAVE`), any D10 is ONBEKEND (`LHK_ONBEKEND` with its
   `bronId`), the citizen has not confirmed the list (`COMPLEETHEID_NIET_BEVESTIGD`), or an
   optional item is missing (D17–D19, D21, D22, named in `ontbrekend`).
3. Otherwise `BEREKEND`. Parameter set 2026.2 is not confirmed, so the deployed model never
   gives it; `api/test/dmn/berekend.test.js` tests this path on a test copy (below).

## Parameter set 2026.2

`bevestigd: false`. Values from the design are used as written (spec D7); the others come from
the Belastingdienst's 2026 tables (spec D5), flagged `TE_BEVESTIGEN`. Percentages are written as
the contract writes them (17.85 means 17,85 %). The split of the credits between tax and
premiums at the AOW age is not a value of its own: it is derived from the rate rows
(8,10 / 17,85 and (0,10 + 9,65) / 17,85), which therefore name BD-hk among their sources
(plan, Task 16 deviation; open questions 8 and 9).

| Code                        | Value  | Unit    | Sources            | Status          |
| --------------------------- | ------ | ------- | ------------------ | --------------- |
| `eersteSchijfGrens`         | 38883  | EURO    | FO, BD-box1        | UIT_HET_ONTWERP |
| `eersteSchijfGrensVoor1946` | 41123  | EURO    | FO, BD-box1        | UIT_HET_ONTWERP |
| `tweedeSchijfGrens`         | 78426  | EURO    | BD-box1            | TE_BEVESTIGEN   |
| `tariefSchijf1Aow`          | 17.85  | PROCENT | FO, BD-box1, BD-hk | UIT_HET_ONTWERP |
| `tariefSchijf1Belasting`    | 8.1    | PROCENT | BD-cijfers, BD-hk  | TE_BEVESTIGEN   |
| `premieAnw`                 | 0.1    | PROCENT | BD-cijfers, BD-hk  | TE_BEVESTIGEN   |
| `premieWlz`                 | 9.65   | PROCENT | BD-cijfers, BD-hk  | TE_BEVESTIGEN   |
| `premieAow`                 | 0      | PROCENT | BD-cijfers         | TE_BEVESTIGEN   |
| `tariefSchijf2`             | 37.56  | PROCENT | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `tariefSchijf3`             | 49.5   | PROCENT | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `maximumPremieInkomen`      | 38883  | EURO    | BD-premies         | TE_BEVESTIGEN   |
| `ahkMaximum`                | 1556   | EURO    | FO, BD-ahk         | UIT_HET_ONTWERP |
| `ahkAfbouwgrens`            | 29736  | EURO    | FO, BD-ahk         | UIT_HET_ONTWERP |
| `ahkAfbouw`                 | 3.195  | PROCENT | FO, BD-ahk         | UIT_HET_ONTWERP |
| `okMaximum`                 | 2067   | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `okAfbouwgrens`             | 46002  | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `okAfbouw`                  | 15     | PROCENT | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `aokBedrag`                 | 540    | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akGrens1`                  | 11965  | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akPercentage1`             | 4.156  | PROCENT | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akGrens2`                  | 25845  | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akBasis2`                  | 498    | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akPercentage2`             | 15.483 | PROCENT | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akGrens3`                  | 45592  | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akBasis3`                  | 2647   | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akPercentage3`             | 0.974  | PROCENT | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akBasis4`                  | 2840   | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akPercentage4`             | 3.25   | PROCENT | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `akGrens4`                  | 132920 | EURO    | FO, BD-cijfers     | UIT_HET_ONTWERP |
| `zvwTarief`                 | 4.85   | PROCENT | BD-zvw             | TE_BEVESTIGEN   |
| `zvwMaximum`                | 79409  | EURO    | BD-zvw             | TE_BEVESTIGEN   |

Sources, all read on 9 December 2026:

- **FO**: Integraal functioneel ontwerp MVP PersoonlijkeAssistent v0.2 (not published; no
  address in the model).
- **BD-box1**: Belastingdienst, Box 1:
  <https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1>
- **BD-cijfers**: Belastingdienst, Cijferbijlage loonheffingen 2026, Uitgave 3:
  <https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2026-lh2091b63fd.pdf>
- **BD-zvw**: Belastingdienst, Percentages Zvw:
  <https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/zorgverzekeringswet/veranderingen-bijdrage-zvw/percentages-zvw>
- **BD-premies**: Belastingdienst, Hoeveel moet u betalen (volksverzekeringen):
  <https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/sociale_verzekeringen/premies_volks_en_werknemersverzekeringen/volksverzekeringen/hoeveel_moet_u_betalen>
- **BD-ahk**: Belastingdienst, Tabel algemene heffingskorting 2026:
  <https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/heffingskortingen/algemene_heffingskorting/tabel-algemene-heffingskorting-2026>
- **BD-hk**: Belastingdienst, fisin 2026, Heffingskortingen:
  <https://www.belastingdienst.nl/wps/wcm/connect/fisin/fisin2026/heffingskortingen>

## Errata in the functional design v0.2

As in the spec, "Errata in the functional design v0.2". The model follows the last column.

| #   | Where in v0.2          | What the design says                                                                                        | What the model and the build do                                             |
| --- | ---------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| E1  | §1.2, T01              | Bram born 1959, AOW in 2025 (inconsistent, flagged)                                                         | Born 12 May 1958, AOW since 12 May 2025 (D6)                                |
| E2  | F06, §3.2              | AHK nil at 78.423 / 78.426 / 78.427                                                                         | Formula; nil at about 78.437,09; mismatch logged (D7)                       |
| E3  | §3.7 table, correction | AHK at 60.000 is 588,06; total 1.128,06                                                                     | 589,07; total with AOK 1.129,07 (D7)                                        |
| E4  | §5.3                   | BEREKEND needs D01–D15 complete, incl. optional D08 and conditional D13                                     | Required items only (D8)                                                    |
| E5  | §4.3.2b vs §3.9        | Data destroyed after 15 min, yet calculations reproducible later                                            | Stateless, trace in the response, no TTL in the baseline (D9)               |
| E6  | §3.6, §10.1d           | Zvw parameters and tax/premium split not specified                                                          | Official 2026 values, flagged (D5)                                          |
| E7  | §1.2 vs wireframe 03   | Lijfrente LHK "Nee" in the text, "ONBEKEND" on the wireframe                                                | Not in the mock; the citizen's own answer; the walkthrough enters Nee (O4)  |
| E8  | §5.1 vs §6.2           | Step names and count differ between chapter 5 and wireframe 00                                              | Screens follow chapter 6; the step indicator counts the eight screens       |
| E9  | §6                     | Building blocks 1, 2 and 4; no block 3                                                                      | Noted only                                                                  |
| E10 | §4.2, D14/D15          | Withheld LH and Zvw only cumulative to the peildatum; no expected rest-of-year withholding, which F10 needs | The mock payers deliver expected withholdings for the rest of the year (O2) |

## Validation and tests

Linked Data Explorer (`npm run validate:dmn`, 10 December 2026): `OK`, 0 errors, 0 warnings,
23 infos (EXEC-001: the CPRMV namespace is not declared; CON-004: 22 `<variable>` elements
without `typeRef`). The test copy below validates the same.

DMN tests (`npm run test:dmn`, on the local Operaton; in CI on a container, plan Task 36):

| File                   | What it covers                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spike.test.js`        | The variable format (Task 3)                                                                                                                                   |
| `inkomen.test.js`      | Parameters, F01, F02, F03, F09 with deduplication, F04                                                                                                         |
| `belasting.test.js`    | Golden values, F05, F08, arbeidskorting, applicable credits, Zvw                                                                                               |
| `scenarios.test.js`    | Bram A, B and C; lhk-een; lhk-onbekend; refund and NIHIL                                                                                                       |
| `status.test.js`       | F12 and `acties` for every status, missing items, out of scope                                                                                                 |
| `berekend.test.js`     | The BEREKEND path on a test copy of the model, the copies themselves, and that no test deploys the model file under its own keys                               |
| `replay.test.js`       | The stored traces and the contract's trace examples replay to the same rule rows, status, parameter set and calculation id; renews them with `UPDATE_TRACES=1` |
| `vergelijking.test.js` | 300 generated cases (seed 2026, `willekeurig.js`) on both engines, and that the engine is the version edge-rule-engine is made for                             |

**Two engines.** Every decision these tests evaluate on Operaton is evaluated again by
`@open-regels/edge-rule-engine`, on the same model and input (`api/test/dmn/vergelijk.js`). Any
difference in a value fails the test, without a tolerance, and names the field and both values; a generated
case also names its number. Operaton stays the engine PA runs on. On a difference: stop, do not
add an exception, and ask the owner which engine is right. Only a replay on an older stored
definition is not compared, because it holds another model.

One false alarm is possible on the local engine, not in CI: Operaton evaluates the newest version
of a key, whichever test file deployed it. After an edit of the model that only one test file ran
and that was then undone, that newest version is still the edited one. Delete the
`pa-dmn-test-*` deployment that holds it from the local engine and run the tests again.

That every code the model can emit (reasons, missing items, actions, parameter codes, B's
`extraInhoudingSoort`) has its text in `api/src/mock/teksten.js` is checked statically, from the
model file, by `api/test/dmn-teksten.test.js` (`npm run test:api`; no engine needed).

**The tests never deploy under the production keys.** The local engine is shared with the
owner's dev server, which evaluates the newest version of `pa_prognose_2026` with the current version tag. So the DMN tests
deploy copies of the model made by `api/test/dmn/testkopie.js`, whose decision ids (the engine's
keys), references to them and definitions id carry a suffix; names and variables stay, so every
FEEL expression and every result reads the same (Part 4 final review I2):

- `_dmntest`: the model unchanged, for every DMN test (`pa_prognose_2026_dmntest`);
- `_test`: the BEREKEND path, below.

Only `bash scripts/deploy-dmn-local.sh` deploys under `pa_prognose_2026` (deployment `pa-dmn`).

**The BEREKEND path.** The `_test` copy has only `bevestigd: false` in `parameters_2026` set to
true; `testkopie` refuses a model without exactly one such literal. Deployed beside the model as
`pa_prognose_2026_test`, it gives `BEREKEND` for Bram without his lijfrente with the list
confirmed (verzamelinkomen 50000, AHK 908.57, OK 1467.30), `INDICATIEF` with only
`BURGEROPGAVE` once the lijfrente is added, and otherwise the same result as the model.

**Stored traces, fixtures and contract examples.** Three sets of files are engine output, made
together from the model by `api/test/dmn/replay.test.js` and never by hand:

- `api/test/dmn/traces/*.json`: the trace the API returns, for the input the API's own tests
  send (Bram after the walkthrough; lhk-een, lhk-onbekend and lh-ontbreekt as the mock gives
  them; Bram with a lijfrente of which nothing is received yet, `lijfrente-niets-ontvangen`);
- `api/test/fixtures/uitkomst-*.json`: the engine's result context for those inputs, which the
  API tests use as the engine's answer;
- the trace examples of getPrognose in `api/openapi.yaml` (`bram`, `voorlopige-aanslag-onbekend`
  with D22 null, `lhk-onbekend`, `lh-ontbreekt`), made with the API tests' decision version
  (`versie` 1) and a fixed time.

A normal run only reads them and replays every trace and contract example on the current model
in `dmn/`, deployed as `pa-dmn-test-replay` under the `_dmntest` keys. A change to the model that changes a result fails
that replay, locally as in CI, with a message to renew. After a deliberate change of the model,
the inputs or the texts, renew all three sets with one command and review the diff; it formats
the files with the repository's Prettier settings:

```bash
cd api
UPDATE_TRACES=1 npx vitest run --config vitest.dmn.config.js test/dmn/replay.test.js
```

The renewal run loads the contract before it rewrites it, so that run may still fail on the old
contract examples. Run `npm run test:dmn` once more afterwards; it must pass.

The traces also replay on the definition they name, as the proof that a trace alone reproduces
its calculation; the calculation id is recomputed with the stored version. That definition is a
local test deployment (`pa-dmn-test-replay` on the local Operaton of whoever renewed the
traces, key `pa_prognose_2026_dmntest`; see `regelversie.definitieId` in each trace, whose
`beslissing` stays `pa_prognose_2026`), not a published version. An engine that does not
know it (a fresh one, as in CI) skips that replay; the replay on the current model
always runs.

## Engine findings (Operaton 2.1.5)

- **Recursion in a context returns null, silently.** A recursive function defined inside a
  FEEL context (for example a fixed point over the sources) gives `null` without an error; a
  probe gave `f(3)` = null (Task 16). The model therefore uses no recursion: F09's
  deduplication is one pass in rank order with `sort` and `for`, which work.
- **An unknown function also gives null silently** (Task 3; see "Date parts" below). Test every
  expression.
- **Keys are not ordered.** A context comes back with its keys in the engine's order, not the
  model's; compare results as objects, never as text.

## Validating, deploying and evaluating

**Deploying is not publishing.** Both PA sites use the version that is published as the current one,
by its deployment id. A deployment on `operaton.open-regels.nl` changes nothing in PA until that
deployment is published with the TTL App (`publications/README.md`). Only a local engine and the one
in CI have no publication: there the API finds the decision by its version tag.

Every deployment is preceded by validation with the Linked Data Explorer (LDE), which the owner
runs on `localhost:3001`. The builder never starts it; if it does not answer, ask the owner.
In CI the deploy workflows run the LDE's published image and validate `dmn/` before they deploy it
to their test engine (`SECURITY-PIPELINE.md`, "The test engine in CI").

- `npm run validate:dmn` (or `bash scripts/validate-dmn.sh [file...]`) sends each `dmn/*.dmn`
  and `publications/*/*.dmn`
  to `POST ${LDE_BASE_URL:-http://localhost:3001/v1}/dmns/validate` with the body
  `{ "content": "<the DMN XML>" }`. It prints `OK` or `FOUT` per file, the issues per layer as
  `[severity] CODE message (line:column)`, and a summary. Exit 0: valid (warnings and infos
  print and do not block). Exit 1: an error or a parse error. Exit 2: the LDE is unreachable or
  answered other than 200.
- `bash scripts/deploy-dmn-local.sh` validates first, then deploys each other version in
  `publications/` as the deployment `pa-dmn-<number>` and `dmn/` as the deployment
  `pa-dmn` to the local Operaton (`localhost:8081`, `demo:demo`) and prints the version per
  decision and the definition id of each published number; it fails when one is missing. Unchanged files deploy nothing new; `--force` deploys a new version
  anyway (`deploy-changed-only=false`), for when another deployment made a newer version of the
  key. It refuses any other engine; deploying to `operaton.open-regels.nl` is the owner's.
- `bash scripts/deploy-dmn-public.sh` is the owner's script for `operaton.open-regels.nl`. It
  validates first, then deploys `dmn/` as the deployment `pa-dmn` (`deploy-changed-only=true`)
  and prints the version and definition id of `pa_prognose_2026` and the engine version. It
  needs `OPERATON_PUBLIC_USERNAME` and `OPERATON_PUBLIC_PASSWORD` in the environment and stops
  with exit 2, before validating, when either is missing. These names are the public engine's
  only, so the local engine's `OPERATON_USER` and `OPERATON_PASSWORD`, which the API, the dev
  server, `test:dmn` and the local scripts read, never carry the public secret (Part 4 final
  review I4). They go only to that origin, only for the deployment and `GET /version`, through
  curl's stdin, and are never printed or stored. `--dry-run` validates and prints what it would
  deploy; `--evaluate` deploys nothing and evaluates Bram on the deployed decision, anonymously.
  The builder runs only those two flags.
- `bash scripts/evaluate-dmn-local.sh` evaluates `pa_prognose_2026` for Bram (with his lijfrente,
  the list confirmed) on the local Operaton. Both it and `deploy-dmn-public.sh --evaluate` run
  `scripts/evaluate-bram.mjs`: it prints the figures of scenario A, B and C and exits 1 when
  they differ from the spec's (A 10.635,49 to pay; B 519,88 more a month, 8.555,97 to pay; C 4
  terms: 3 × 2.658,87 and 2.658,88, nothing left to pay).

### Public deployment

| Date             | Engine                                    | Deployment                             | `pa_prognose_2026`                                                   |
| ---------------- | ----------------------------------------- | -------------------------------------- | -------------------------------------------------------------------- |
| 10 December 2026 | `operaton.open-regels.nl`, Operaton 1.0.0 | `a9b5bafb-f4c5-11f1-938d-9ede454954c0` | version 1, `pa_prognose_2026:1:a9bb8769-f4c5-11f1-938d-9ede454954c0` |
| 10 December 2026 | `operaton.open-regels.nl`, Operaton 1.0.0 | `f59b56f7-f4cc-11f1-938d-9ede454954c0` | version 2, `pa_prognose_2026:2:f5b128f5-f4cc-11f1-938d-9ede454954c0` |
| 19 December 2026 | the same, from the TTL App                | `f2dc9535-fb94-11f1-938d-9ede454954c0` | version 3, published as **2026.1**                                   |
| 19 December 2026 | the same, from the TTL App                | `32d8ac2b-fb97-11f1-938d-9ede454954c0` | version 4, 2026.2, not published                                     |
| 19 December 2026 | the same, from the TTL App                | `2ef1268e-fb99-11f1-938d-9ede454954c0` | version 5, published as **2026.2**, the current version              |

Validation before the deployment: 0 errors, 0 warnings, 23 infos (CPRMV namespace not declared;
`typeRef` missing on 22 variables). All 18 decisions were deployed at version 1. Version 2 is
the model after the Part 4 final review (scenario B's kind and amount, D14 for a self-declared
source that has paid nothing yet), deployed the same day with the same validation result.

`--evaluate` on the public engine, run on version 1, gives Bram's figures exactly as the spec
and the local engine (Operaton 2.1.5): scenario A balance 10635.49 (BIJBETALEN); B at the SVB
519.88 extra a month, balance 8555.97; C 4 terms of 2658.87, the last 2658.88, balance 0 (NIHIL); status INDICATIEF.

The public engine runs Operaton 1.0.0, the local one 2.1.5. The PA decisions are planned to move
to a dedicated `acc.operaton.open-regels.nl` running the same version as the local engine; CI
pins that version, 2.1.5 (Task 36).

Version 2 has the same rules and values as `dmn/pa_prognose_2026.dmn`. It was deployed before the
version number: it has no version tag and calls its parameter set 2026.1. PA does not use it any more. The
deployments of versions 3 and 5 must stay: the publication names them.

## Passing inputs

Proven on Operaton 2.1.5 by the engine spike (`api/test/dmn/spike.test.js`), via
`POST /decision-definition/key/<key>/evaluate`.

- **A list of contexts** is sent as a `Json` variable whose `value` is the JSON text of the list:
  `{ "bronnen": { "type": "Json", "value": "[{\"bruto\":12000},{\"bruto\":20000.5}]" } }`.
  Inside FEEL it is a list of contexts: `count(bronnen)`, `sum(bronnen.bruto)` and
  `bronnen.bruto` (a list of numbers) all work. The `Object` variant with
  `serializationDataFormat` was not needed.
- **A date** is sent as a `String` in ISO form: `{ "peildatum": { "type": "String", "value": "2026-08-31" } }`.
  The decision converts it with `date(peildatum)`.
- **Decision form:** a decision with a literal expression (`expressionLanguage="feel"`) and a
  `<variable name="resultaat">`. The `<variable>` element comes before the
  `<informationRequirement>` elements, otherwise Operaton refuses the file (ENGINE-22004).
- **Date parts:** use `date(peildatum).month`. `month of` is not a FEEL built-in (DMN 1.3 has
  `month of year(date)`, which returns the month name, and the `.month` property). Operaton
  yields `null` silently for an unknown function, so a typo in a function name is not an
  error: test every expression.
- **Nulls:** a `null` field in a list element reaches FEEL as `null` and comes back as `null`.

## Reading the result

The response is a list with one entry per result; the entry maps the decision variable to
`{ "type": null, "value": ..., "valueInfo": null }`. A FEEL context comes back as a plain JSON
object in `value`, with numbers as JSON numbers; no parsing of a string is needed:

```json
[
  {
    "resultaat": {
      "type": null,
      "value": {
        "aantal": 2,
        "totaal": 32000.5,
        "maandenNaPeildatum": 4,
        "perBron": [12000, 20000.5]
      },
      "valueInfo": null
    }
  }
]
```

Unwrapping is therefore `results[0].<name>.value`.
