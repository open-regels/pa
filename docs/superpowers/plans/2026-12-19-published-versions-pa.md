# PA follows the published versions of its rules: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PA calculates with the version of the rules that is published as current, and shows on a new screen what an earlier version gives.

**Architecture:** A new API module reads the version list from TriplyDB and keeps it for five minutes. The Operaton client evaluates exactly the deployment that list names, instead of the newest one. The contract gains one operation, one query parameter and three trace fields; the front end gains screen 6c and one notice for fictional rules.

**Tech Stack:** `api/`: JavaScript (ES modules), Node 22, Vitest. Front end: React, React Router, zod, LUX, Playwright with axe. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-19-published-versions-design.md`, section "PA" and step 4 of "Order of work".

## Choices for the owner to check

1. **The comparison shows the whole breakdown of screen 5, not the four rows of the sketch.** The four rows leave out the tax credits and a provisional assessment already paid, so they do not add up to the balance for everybody. The API already delivers all six rows with their labels, so the page adds nothing. Agreed by the owner on 19 December 2026.
2. **After a failed read of TriplyDB, PA waits one minute before it tries again.** Otherwise every page waits for a server that does not answer. Until then it uses the list it has, up to 24 hours old.
3. **The recorded list is used for a local engine only, and always there.** A public engine without `REGELVERSIES_SPARQL_URL` gives the 503. There is no silent choice between the two.
4. **Versions are ordered by number, newest first.** Which one is current comes from the publication only.

## Global Constraints

- Ask the owner before every commit, showing subject and body. No Claude attribution. Never bypass a hook.
- The builder pushes the branch and opens the pull request; the owner merges it, and only after both versions are published in `RONL`.
- Never start, stop or restart the owner's dev server, Operaton or LDE. Never run `npm ci`. DMN goes to the local Operaton only.
- Contract first: a field goes into `api/openapi.yaml`, with an example, before code uses it; then `src/api/schemas.ts`.
- No rule, rate, date comparison or difference between amounts in `src/` or `api/`. PA never falls back to "the newest on Operaton".
- Requests to TriplyDB hold no personal data, scenario or session. Errors and logs hold no address, query or response text.
- Strict CSP, WCAG 2.2 AA, one H1 per page, axe on every distinct state. `src/pages`, `src/features` and `src/components` never import from `src/shell/`.
- Service: `https://regels.overheid.nl/services/pa-prognose-2026`. Decision key: `pa_prognose_2026`. Version number: `^20[0-9]{2}\.[1-9][0-9]{0,2}$`.
- `REGELVERSIES_SPARQL_URL` is `https://api.open-regels.triply.cc/datasets/stevengort/RONL/sparql` on both sites (answers without a login; tried on 19 December 2026). This is the address the TTL App reads too. The one of the TriplyDB service `RONL` runs behind until that service is updated.
- Dutch copy exactly as in this plan; the owner's B1 review follows on the preview.
- Contract and API version: 1.6.0.

## Review Focus

- **TriplyDB is slow or down while many people use PA:** one read at a time, at most 5 seconds, then the old list; not one slow read per request. (Task 1)
- **The published list is damaged, or stands there twice:** PA keeps the last good list and never uses half a list. (Task 1)
- **A number is published with a deployment that holds another version:** 503, never an amount under the wrong number. (Task 2)
- **Somebody opens an old link, `?vergelijk=2025.9` or `?vergelijk=<script>`:** a clear message, and the list of versions still shows. (Task 5)
- **The fictional version becomes the current one:** every screen with its amounts says so. (Task 4)

## Files

| File                                                                                       | Task | Responsibility                                      |
| ------------------------------------------------------------------------------------------ | ---- | --------------------------------------------------- |
| `api/src/regels/publicatie.js` (new)                                                       | 1    | The query, the request and the check of the answer  |
| `api/src/regels/opgenomen.js` (new)                                                        | 1    | The recorded list, for a local engine               |
| `api/src/regels/regelversies.js` (new)                                                     | 1    | Chooses the source, keeps the list, finds a version |
| `api/src/operaton/client.js`                                                               | 2    | Finds and checks the definition of one version      |
| `api/src/rekenen/prognose.js`, `spoor.js`, `api/src/resources/index.js`, `prognoses.js`    | 2, 3 | Pass the version on; the trace                      |
| `api/src/resources/regelversies.js` (new)                                                  | 3    | `GET /regelversies`                                 |
| `api/openapi.yaml`, `api/CHANGELOG.md`, `src/api/schemas.ts`, `src/api/operaties.ts`       | 2, 3 | The contract 1.6.0 and its front-end side           |
| `scripts/deploy-dmn-local.sh`, `validate-dmn.sh`, `evaluate-bram.mjs`, `deploy-model.js`   | 2    | Both versions on the local and CI engines           |
| `src/features/regelversies/RegelversieMelding.tsx` (new)                                   | 4    | The notice with amounts that must not be used       |
| `src/features/uitleg/Berekening.tsx`, `src/pages/GegevensEnRegelsPage.tsx`, screens 4 to 8 | 4    | The number on 6b, the link, the notice              |
| `src/pages/RegelversiesPage.tsx`, `src/features/regelversies/` (new)                       | 5    | Screen 6c                                           |
| `e2e/regelversies.spec.ts` (new)                                                           | 5    | The walkthrough                                     |
| `scripts/set-regelversies-setting.sh` (new)                                                | 6    | The app setting on both sites, run by the owner     |
| `api/README.md`, `dmn/README.md`, `publications/`, `docs/runbook.md`, `docs/roadmap.md`    | 6    | The documentation and the published files           |

---

### Task 1: Read the version list

**Files:** the Task 1 rows, each with its `*.test.js`; `api/test/publicaties.test.js`.

**Interfaces (produced):**

- A version, everywhere in `api/`: `{ nummer, huidig, gepubliceerdOp, wijziging, fictief, deploymentId }`. `wijziging` is absent without a note. `deploymentId` is absent in the recorded list.
- `publicatie.js`: `class RegelversiesFout extends OperatonError`, so every page that already copes with an engine that is down copes with this too; `leesPublicatie({ url, fetch, timeoutMs = 5000 }): Promise<Versie[]>`.
- `opgenomen.js`: `OPGENOMEN: readonly Versie[]`.
- `regelversies.js`: `createRegelversies({ env, lokaal, fetch, klok = Date.now })` → `{ lijst(): Promise<Versie[]>, versie(nummer?: string): Promise<Versie | undefined> }`. `versie()` gives the current one. `lokaal` comes from the client's `isLocal`, which is exported for this.

- [x] **Step 1: Write `publicatie.test.js`** against a fake `fetch` with SPARQL JSON answers:
  - two versions give `['2026.2', '2026.1']` in that order, also when the rows come the other way round, and `2026.10` comes before `2026.9`;
  - `huidig` follows `dcat:hasCurrentVersion`: with 2026.1 as current, only 2026.1 has `huidig: true`, and the order stays by number;
  - `adms:status` `UnderDevelopment` gives `fictief: true`, `Completed` gives `false`, and no status or another one is a `RegelversiesFout` (missing is never "nee");
  - the query names the service, is sent as a POST with `Content-Type: application/sparql-query`, `Accept: application/sparql-results+json` and `redirect: 'error'`, and has no `Authorization`;
  - a `RegelversiesFout` for each of: no rows, no current version, a current version that is not in the list, the same number twice, a missing number, deployment id, key or date, a key other than `pa_prognose_2026`, a number outside the pattern, HTTP 500, no JSON, a time-out, a URL that is not `https:`;
  - no error message contains the URL or the response text.

- [x] **Step 2: Write `regelversies.test.js`** with a fake clock:
  - two calls within 5 minutes read once; after 5 minutes it reads again and a new current version counts;
  - ten calls at the same moment share one read;
  - after a failed read the old list is used; the next attempt comes after 1 minute, not at once;
  - a list older than 24 hours is not used after a failed read: `RegelversiesFout`;
  - without any list, a failed read gives `RegelversiesFout`, and the next call tries again after 1 minute at the latest (a call within that minute fails at once);
  - a local engine gives `OPGENOMEN` and never calls `fetch`, also when the URL is set;
  - a public engine without the URL gives `RegelversiesFout`;
  - `versie()` gives the current one, `versie('2026.1')` that one, `versie('2026.9')` `undefined`.

- [x] **Step 3: Extend `publicaties.test.js`:** `OPGENOMEN` has exactly the numbers of the folders in `publications/`, with 2026.2 as current and only 2026.1 as `fictief`.

- [x] **Step 4: Run** `npx vitest run src/regels test/publicaties.test.js` in `api/`. Expected: FAIL, the modules do not exist.

- [x] **Step 5: Implement the three modules.** The query is that of `publishedVersionsQuery` in the TTL App (`ttl-editor/src/utils/ruleVersions.js`), without `?previous`: one row per version, the optional properties in `OPTIONAL`. `OPGENOMEN`, until Task 6 replaces the dates and notes by the published ones:

  | nummer | huidig | gepubliceerdOp | fictief | wijziging                                                                  |
  | ------ | ------ | -------------- | ------- | -------------------------------------------------------------------------- |
  | 2026.2 | true   | 2026-12-19     | false   | De regels voor 2026, zonder de bedachte vrijstelling uit voorbeeld 2026.1. |
  | 2026.1 | false  | 2026-12-19     | true    | Over de eerste € 10.000 inkomen betaalt u geen bijdrage Zvw.               |

- [x] **Step 6: Run the same command.** Expected: PASS.
- [x] **Step 7: Commit** after the owner's yes: `feat(api): read the published versions of the rules`.

### Task 2: Evaluate exactly that version

**Files:** the Task 2 rows with their tests; `api/test/api.js`, `api/test/dmn/replay.test.js`, the traces and fixtures it renews; both deploy workflows (comments only).

**Interfaces:**

- Consumes: `createRegelversies` and the version shape of Task 1.
- Produces:
  - `zoekDefinitie(versie, cfg): Promise<{ versie, definitieId }>`, which replaces `getDecisionVersion`;
  - `evaluatePrognose(variables, versie, cfg)` → `{ uitkomst, regelversie: { nummer, huidig, fictief, versie, definitieId } }`;
  - `createOperatonClient(cfg, { regelversies })` → `{ evaluatePrognose(variables, { nummer } = {}), regelversies }`;
  - `berekenPrognose(gegevens, { instantie, nummer }, deps)`;
  - `berekeningId(invoer, { nummer, versie }, parametersetId)`.

- [x] **Step 1: Contract.** In `Spoor.regelversie` add, required: `nummer` (string, the pattern, example `'2026.2'`), `huidig` and `fictief` (boolean). `info.version` 1.6.0. Same in `Spoor` in `src/api/schemas.ts`.

- [x] **Step 2: Write the failing tests.**
  - `client.test.js`, public engine: asks `/decision-definition?deploymentId=<id>&key=pa_prognose_2026` and evaluates the id it gets; the newest version is never asked for. `OperatonError` for: an empty list, two definitions, another key, `versionTag` `2026.1` or `null` where `2026.2` was published. In each of these cases nothing is evaluated.
  - `client.test.js`, local engine and a version without `deploymentId`: asks `/decision-definition?key=pa_prognose_2026&versionTag=2026.2&sortBy=version&sortOrder=desc&maxResults=1`. A version without `deploymentId` on a public engine is an `OperatonError`.
  - `spoor.test.js`: the trace has the three new fields; the same inputs with another `nummer` give another `berekeningId`; a parameter with `naam: 'Bijdrage Zvw, vrijstelling (bedacht)'` shows that name without asking `teksten.parameter`; a parameter without `naam` keeps its text, and without either the forecast still fails.
  - Resources: with a `RegelversiesFout` `GET /prognoses/2026` gives the existing 503, and `GET /situatie`, `/inkomsten` and `/loonheffingskorting` still answer 200 without the rule texts.

- [x] **Step 3: Run** `npm run test:api`. Expected: FAIL on these tests only.

- [x] **Step 4: Implement.** `createHandlers` makes one `createRegelversies` per process, next to its one client. `maakApi` in `api/test/api.js` gets a fake engine that answers the local lookup by tag for both versions.

- [x] **Step 5: Both versions on the local and CI engines.**
  - `validate-dmn.sh` without arguments checks `dmn/*.dmn` and `publications/*/*.dmn`.
  - `deploy-dmn-local.sh` first deploys each `publications/<nummer>/pa_prognose_2026.dmn` that differs from the one in `dmn/`, as deployment `pa-dmn-<nummer>`, then `dmn/` as `pa-dmn`. The check at the end goes per version: it finds the newest definition with that version tag and prints `Version 2026.1: definition id …`. It fails when one is missing. `--force` works for both.
  - `deploy-model.js` does the same on the throwaway engine, as `pa-dmn-test-walkthroughs-<nummer>` and `pa-dmn-test-walkthroughs`.
  - `evaluate-bram.mjs` finds the definition by the tag of the current version in `OPGENOMEN`, newest first, and evaluates it by id. It prints the number.
  - `deploy-dmn-public.sh`: the comment and the last message say that PA uses this only after publication in the TTL App.

- [x] **Step 6: Renew the traces** with `UPDATE_TRACES=1 npx vitest run --config vitest.dmn.config.js test/dmn/replay.test.js` in `api/`. Check in the diff that only `berekeningId`, `berekendOp` and `regelversie` change; no amount.

- [x] **Step 7: Run** `bash scripts/deploy-dmn-local.sh`, then in parallel `npm run test:api`, `npm run test:dmn`, `npm run lint:contract`, `bash scripts/evaluate-dmn-local.sh`. Expected: all pass; the script prints both versions; Bram's amounts match the spec.

- [x] **Step 8: Commit** after the owner's yes: `feat(api): calculate with the version that is published as current`.

### Task 3: The versions in the contract

**Files:** the Task 3 rows with their tests; `api/src/mock/teksten.js`, `src/pages/ScenariosPage.tsx`.

**Interfaces (produced):**

- `GET /regelversies`, `operationId: listRegelversies`, tag `Prognose`: `{ versies: [{ nummer, huidig, gepubliceerdOp, wijziging?, fictief }] }`, `minItems: 1`; 406, 500 and 503 as `getPrognose`. No `deploymentId` in the answer.
- `GET /prognoses/{belastingjaar}?regelversie=`: the pattern of the Global Constraints.
- `src/api/operaties.ts`: `listRegelversies(): Promise<Regelversies>` and `getPrognose({ instantie, regelversie }?: { instantie?: string; regelversie?: string })`. Screen 7 is the only caller that passes something now.

- [x] **Step 1: Contract**, with the two versions of Task 1 as the example of `listRegelversies`, and a 404 example `regelversie` of `getPrognose`: title `Deze versie van de rekenregels kennen we niet`, `burgerActie` `Kies een andere versie.` (also in `PROBLEMEN`). Changelog entry 1.6.0.

- [x] **Step 2: Write the failing tests.**
  - `GET /regelversies` gives the list and no `deploymentId`; a `RegelversiesFout` gives the 503.
  - `GET /prognoses/2026?regelversie=2026.1` evaluates 2026.1 and has `spoor.regelversie.nummer` `2026.1`, `huidig: false`, `fictief: true`; without it 2026.2; together with `instantie` both count.
  - `regelversie` = `''`, `2026`, `2026.01`, `<script>` or given as a list: 400. `2025.9`: 404 with the text above. In both cases nothing is evaluated.
  - The front-end operations build `/regelversies`, `/prognoses/2026`, `?instantie=b-3k9q` and `?regelversie=2026.1`.

- [x] **Step 3: Run** `npm run test:api` and `npx vitest run src/api`. Expected: FAIL on these tests only.
- [x] **Step 4: Implement** `api/src/resources/regelversies.js`, the parameter in `prognoses.js` and the front-end operations.
- [x] **Step 5: Run** `npm run test:api`, `npm test`, `npm run typecheck` and `npm run lint:contract`. Expected: PASS.
- [x] **Step 6: Commit** after the owner's yes: `feat(api): offer the published versions of the rules`.

### Task 4: The number and the notice on the existing screens

**Files:** the Task 4 rows with their page tests.

**Interfaces (produced):** `RegelversieMelding({ regelversie }: { regelversie: Spoor['regelversie'] })`: a `Melding` of type `waarschuwing`, or nothing for a current version that is not fictional.

| `fictief` | `huidig` | Text                                                                                                     |
| --------- | -------- | -------------------------------------------------------------------------------------------------------- |
| true      | either   | Versie {nummer} is een fictief voorbeeld. Deze regels hebben nooit gegolden. Gebruik deze bedragen niet. |
| false     | false    | De bedragen van versie {nummer} gelden niet meer. Gebruik ze niet.                                       |
| false     | true     | (no notice)                                                                                              |

- [x] **Step 1: Write the failing tests.**
  - The component: the three rows of the table, with axe on both texts.
  - Screens 4, 5, 6, 6b, 7 and 8: with `fictief: true, huidig: true` in the trace the notice stands before the first amount; with the contract's example there is none.
  - Screen 6b: `Rekenregels` reads `Versie 2026.2 (pa_prognose_2026)`, without the number Operaton gave the deployment (that stays in the API), and a link `Versies van de rekenregels` goes to `/uitleg/regelversies`.

- [x] **Step 2: Run** `npx vitest run src/pages src/features`. Expected: FAIL on these tests only.
- [x] **Step 3: Implement.** On screen 7 the notice follows the page's frame, so a new choice of payer does not announce it again.
- [x] **Step 4: Run** `npm test`, `npm run typecheck` and `npm run lint`. Expected: PASS.
- [x] **Step 5: Commit** after the owner's yes: `feat: show the version of the rules, and a notice with fictional ones`.

### Task 5: Screen 6c, the versions next to each other

**Files:** the Task 5 rows; `src/routes.tsx` with its test.

**Interfaces:**

- Consumes: `listRegelversies`, `getPrognose({ regelversie })`, `RegelversieMelding`, `Tabel`, `KaartMetGegevens`.
- Produces: `regelversiesLoader(request: Request)` → `{ versies, vergelijking? }`. `vergelijking` is `Promise<{ huidig: Prognose; gekozen: Prognose }>`, only when the address has `vergelijk`, whose value goes to the API as it is.

The page, part of step 6 like 6b, with `Vorige stap` to `/uitleg/gegevens-en-regels`:

- H1 `Versies van de rekenregels`; intro `We rekenen altijd met de nieuwste regels. Hier ziet u wat uw prognose is met een andere versie.`
- A card per version, in the API's order: heading `Versie 2026.2 (huidige versie)` or `Versie 2026.1`; `Fictief voorbeeld` as text for a fictional one; `Gepubliceerd op 19 december 2026`; the API's `wijziging`. Each version that is not current has a GET form with the button `Vergelijk met de huidige versie`, described by its heading, so two buttons can be told apart.
- With `?vergelijk=`: `RegelversieMelding` first, then the table with caption `Uw prognose met twee versies`, columns `Onderdeel`, `Versie 2026.2 (nu)` and `Versie 2026.1`, and the six rows of the API's `opbouw`, the balance as the total row. No difference, no actions, no next step.

- [x] **Step 1: Write the failing page tests**, with axe on each state. The second forecast is the contract's `bram` example with `nummer` 2026.1, Zvw € 2.182,50 and balance € 10.150,49.
  - Both cards, the order, the dates and the one button; loading, and the 503 with `Probeer opnieuw`.
  - The comparison: € 2.667,50 next to € 2.182,50, € 10.635,49 next to € 10.150,49, the notice before the table, and no link to `/volgende-stap`.
  - An unknown provisional assessment (`null`) reads `Niet bekend` in both columns.
  - `NIET_BEREKENBAAR`: no table, and the text `We kunnen nu geen prognose maken. Daarom kunnen we de versies niet vergelijken.`
  - `?vergelijk=2025.9` (404) and `?vergelijk=<script>` (400): the API's title and action without `Probeer opnieuw`; the cards still show.
  - `?vergelijk=2026.2`, the current version: the cards only.
  - After a choice the focus moves to the comparison's heading `Vergelijking met versie 2026.1`.

- [x] **Step 2: Run** `npx vitest run src/pages/RegelversiesPage.test.tsx`. Expected: FAIL, no such page.
- [x] **Step 3: Implement** the page, its two features (`VersieKaart`, `VergelijkTabel`) and the route.
- [x] **Step 4: Write `e2e/regelversies.spec.ts`** with `testMetRekenkern`: Bram, from screen 6b by the link, choose 2026.1, see the amounts and the notice, axe, then back to the same place with the browser's back button. Also by keyboard only, and on a phone width without sideways scrolling of the page. (`csp.spec.ts` needs no change: it checks the watcher itself, and that watcher runs in every walkthrough, so also on this page.)
- [x] **Step 5: Run** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check-bundle` and `npm run test:e2e`. Expected: PASS.
- [x] **Step 6: Ask the owner** for the visual check, then **commit** after the yes: `feat: compare the forecast with an earlier version of the rules`.

### Task 6: The setting, the published files and the documentation

**Files:** the Task 6 rows; `vite/paApiPlugin.js` and its test; `CLAUDE.md`.

- [x] **Step 1: `scripts/set-regelversies-setting.sh`**, in the style of `set-feedback-settings.sh`: sets `REGELVERSIES_SPARQL_URL` on `pa-acc` and `pa-stable`, idempotent, `--dry-run`, prints names only. It is the owner's to run. The value is no secret.
- [x] **Step 2: `paApiPlugin.js`** passes `REGELVERSIES_` settings on, with a test, so the real publication can be tried from a local server.
- [x] **Step 3: After the owner has published both versions:** read the list from `RONL` with `leesPublicatie` and check it: two versions, 2026.2 current, 2026.1 fictional, and on the public engine each deployment id holds that version tag. Put the two downloaded `.ttl` files in `publications/`. `OPGENOMEN` takes the published dates and notes; a test in `publicaties.test.js` compares it with the list in `publications/2026.2/pa-prognose-2026.ttl`.
  - Deviation (19 December 2026): the TTL App's test had replaced the texts of the five concepts by general ones. The files in git keep our own texts; the README says so.
- [x] **Step 4: Try it against the real publication:** evaluate Bram with both versions through `createHandlers` with the public engine and the real URL. Expected: € 10.635,49 and € 10.150,49.
- [x] **Step 5: Documentation.**
  - The design and `publications/README.md` say that a publication replaces the earlier one. It does not yet: TriplyDB adds a graph. Say what the backend does by then, and correct the step that expects 2026.1 in the form before 2026.2 is published.
  - `api/README.md` and `docs/runbook.md`: the setting, the five minutes, the 24 hours, and what to check when the forecast gives a 503 after a publication.
  - `dmn/README.md`: deploying is not publishing. `publications/README.md`: the step "put the new version in `OPGENOMEN`".
  - `CLAUDE.md`: the rule "PA uses the published version, never the newest on Operaton", and `api/src/regels/` in the map.
  - `docs/roadmap.md`: job 2 as it is then.
- [x] **Step 6: Run everything** in the table of `CLAUDE.md`, `npm run check-supply-chain` included. Expected: each exits 0.
- [ ] **Step 7: Commit** after the owner's yes: `docs: PA follows the published versions of its rules`.
- [x] **Step 8: One fresh review of the whole branch**, then fix what it finds, test first.
- [ ] **Step 9: Push and open the pull request** after the owner's yes. Its text says that the owner runs `set-regelversies-setting.sh` **before** merging: without the setting the forecast on `acc` gives a 503. Check on the pull request's preview whether a preview gets the settings of `acc`.
- [ ] **Step 10: After the merge, on `acc`:** Bram has the same amounts as before, and screen 6c shows 2026.1. Then a PA release brings it to the stable site (step 5 of the design).
