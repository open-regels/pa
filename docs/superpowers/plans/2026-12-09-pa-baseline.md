# PA Baseline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Persoonlijke Assistent baseline: eight screens end to end for `bram` on mock data, with F01–F12 for 2026 as DMN on Operaton, a trace with every forecast, on `acc.pa.open-regels.nl`.

**Architecture:** LVG's shape with an own shell. `api/` (Node 22, contract first) gathers mock source data and the tab's sandbox, sends one input context to the Operaton decision `pa_prognose_2026`, and maps its result context into responses with Dutch texts and a trace. The front end (React 18, React Router 7, strict TypeScript, LUX) only presents what the API returns. Azure Static Web Apps host both, `acc` and `main`.

**Tech Stack:** React 18, TypeScript (strict), React Router 7 (data mode), LUX components, tokens and font, SCSS modules, zod, Vite 8, Vitest 5, Testing Library, axe, Playwright with `@axe-core/playwright`, Node 22 Azure Functions v4 as SWA managed functions, Spectral with the ADR ruleset, Operaton 2.1.5, DMN 1.3 with FEEL, the Linked Data Explorer DMN validator, GitHub Actions. Versions as LVG's `package.json` on `acc`, subject to the 14-day cooldown.

**Spec:** `docs/superpowers/specs/2026-12-09-pa-baseline-design.md`

**Reference:** `../lvg` (branch `acc`, read-only). "Port from LVG" means: copy the named file, rename `LVG`/`lvg` to `PA`/`pa` (headers `X-PA-Sessie`, `X-PA-Scenario`; setting `PA_SCENARIOS`; storage keys `pa-sessie`, `pa-scenario`), drop what the spec does not use (Wonen, consent, feedback, social cards unless named), keep its tests and adapt them.

## Global Constraints

- **Commits:** ask the owner before every `git commit`. Stage, report, stop. One message may approve several named commits. No Claude attribution anywhere: commits, pull requests, issues, comments, files.
- **Pull requests:** the builder pushes the branch and opens the pull request (`gh pr create`, no attribution); the owner merges every pull request (decided by the owner on 10 December 2026, as for all IOU components). Never push to `acc` or `main` (the one-time bootstrap is done). Each part branches from an up-to-date `acc`, in the main checkout, no worktree; one pull request per part.
- **Gates:** never `--no-verify`, `HUSKY=0` or `SKIP=`. A failing hook is reported.
- **Servers and installs:** never start or stop the owner's dev server, the local Operaton or the Linked Data Explorer; never run `npm ci`. Add dependencies with `npm install`; `.npmrc` sets `min-release-age=14`; never force a version past it; report new transitive peers.
- **Browser checks:** run `npm run test:e2e` (its own preview servers on ports 4173 and 4174) before asking to commit a UI change. The owner does the visual design check.
- **Questions:** one at a time, in chat, with a recommendation. If the plan is wrong or incomplete, stop and ask; record an agreed deviation under its task, in the same commit.
- **Azure:** say what will be created or changed (names, region, values) and wait for the owner's yes. Owner-side steps are bash scripts in `scripts/`: idempotent, `set -euo pipefail`, no secrets in the file, `--dry-run`, a comment block on what they change.
- **Naming:** `main` is the "stable release", never "production". Code, comments, docs in English; interface copy in Dutch B1, exactly as in the spec; API field names Dutch, as the spec's examples.
- **No business logic in `src/`**: no rates, thresholds, credits, rounding, date comparisons, status derivations or choice of actions. `src/lib/format.ts` only formats with `Intl` in `nl-NL`.
- **The DMN decides**; `api/` gathers, calls Operaton, maps outputs and adds texts; no fallback rule.
- **Contract first**: a field enters `api/openapi.yaml` with an example before code uses it; `src/api/schemas.ts` follows; `npm run lint:contract` passes.
- **Layers**: only `src/api/` fetches and validates with zod; pages get data from loaders; features and components take data and text as props; storage never read while rendering; `src/pages`, `src/features`, `src/components` never import from `src/shell`.
- **Strict CSP**: no `style` attributes or inline scripts; LUX runtime styles through `vite/luxCssPlugin.js`.
- **Errors**: `application/problem+json` with `burgerActie`.
- **Operaton only from `api/`**; `check-bundle` forbids `operaton.open-regels.nl`, `localhost:8081`, `demo:demo` in `dist/`.
- **Privacy**: no BSN in the mock at all; opaque ids (`p-…` person, `b-…` source); no personal data in URLs, logs or storage; logs carry an error's name only.
- **Missing is never zero**: `null` stays `null` from source to DMN.
- **Rounding**: the DMN rounds each reported component to cents, half up; totals are sums of rounded components; the API does not round again.
- **DMN validation**: every deployment of `dmn/` is preceded by `scripts/validate-dmn.sh` against `POST ${LDE_BASE_URL:-http://localhost:3001/v1}/dmns/validate`; errors block, warnings print.
- **Runtime**: everything in `api/` runs on Node 22; the front-end toolchain uses `.nvmrc` (24.22.2, as LVG).
- **Tests**: Vitest, importing from `vitest` explicitly. API tests in Node; component and page tests with `// @vitest-environment jsdom` and axe. Fixtures come from the contract's examples. DMN tests against a real Operaton.
- **Reporting a part done**: run and show `npm test`, `npm run test:api`, `npm run test:dmn` (from Part 4), `npm run validate:dmn` (from Part 4), `npm run lint:contract`, `npm run lint`, `npm run typecheck`, `npm run test:e2e` (from Part 5), `npm run check-format`, `npm run build`, `npm run check-bundle`.

## Review Focus

1. **The lijfrente form with odd amounts** (`5.000,50`, `5000,5`, empty, negative, received above the annual amount): the API answers `400` with `fouten` per field and the page shows them; nothing is stored. Tests in Task 11 (API) and Task 26 (page).
2. **A stale or foreign `bronId`** (`/loonheffingskorting/b-nope`, `?instantie=b-nope`, a lijfrente id after `Opnieuw beginnen`): `404` problem with `burgerActie`, never a crash or a default. Tests in Tasks 11, 12 and 27.
3. **Operaton down or slow** (timeout 10 s, 5xx, a result without required outputs): `/prognoses/2026` answers `503` with the spec's texts, screens 1b–3 still render with `Deze uitleg is nu niet beschikbaar.`. Tests in Tasks 10, 12 and 29.
4. **Scenario header on the stable release**: `X-PA-Scenario` ignored unless `PA_SCENARIOS=on`; the stable build has no switch. Tests in Task 7 and Task 23.
5. **Status leaks**: under NIET_BEREKENBAAR no element on screens 4–8 contains a `€` amount computed by the DMN. Page tests in Tasks 28–32 assert `queryByText(/€/)` is absent in the forecast areas, and the walkthrough in Task 34 checks every screen.

---

## Part 0: Documents

Branch: `docs/pa-baseline` (exists; spec committed).

### Task 0: Plan, CLAUDE.md, runbook

**Files:**

- Create: `docs/superpowers/plans/2026-12-09-pa-baseline.md`, `CLAUDE.md`, `docs/runbook.md`
- Create (owner decides): `docs/designs/fo-v0.2/*.png`, `docs/Integraal functioneel ontwerp MVP PersoonlijkeAssistent v0.2.docx`

- [x] **Step 1:** Write the plan, `CLAUDE.md` (LVG's shape: what this is, current work, working with the owner, rules the code must keep, language, accessibility, commands, repository map) and `docs/runbook.md` (roles, the iteration loop, release, local setup with Operaton and the LDE, scenarios, the sandbox, checks, review checklist, waiting on others, iteration log).
- [x] **Step 2:** Ask the owner whether the wireframe PNGs and the docx go into the public repository.
- [x] **Step 3:** After the owner's go-ahead, commit `docs: add PA baseline plan, CLAUDE.md and runbook` and `docs: add functional design v0.2 and wireframes`, push, and open the pull request into `acc` (#1, merged).
- [x] **Step 4:** Owner approves spec and plan. No code before that.

---

## Part 1: Repository and tooling

Branch: `feat/tooling` from `acc`.

### Task 1: Front-end toolchain and supply-chain gates

**Files:**

- Create: `package.json` (`"name": "pa"`, version `2026.12.0`, LVG's scripts minus `build:feedback`, `check-previews` later, plus `validate:dmn`, `test:dmn`), `package-lock.json`, `.nvmrc`, `.npmrc`, `tsconfig.json`, `vite.config.js`, `eslint.config.mjs`, `.prettierrc` / `.prettierignore` as LVG, `.husky/pre-commit`, `.husky/pre-push`, `renovate.json`, `dependency-register.json`, `lockfile-review.json`, `index.html`, `src/main.tsx` (renders `Persoonlijke Assistent` placeholder), `src/vite-env.d.ts`
- Port from LVG: `scripts/check-deps.sh`, `scripts/write-deps-marker.mjs`, `scripts/check-bundle.mjs` (+ test), `scripts/dependency-gate.mjs` (+ test), `scripts/dependency-review.mjs` (+ test), `scripts/lockfile-diff.mjs` (+ test), `scripts/write-sbom.mjs` (+ test), `scripts/audit-signatures.sh`, `scripts/audit-tree.mjs`, `scripts/check-supply-chain.mjs`, `vite/luxCssPlugin.js` (+ test), `vite/swaHeadersPlugin.js` (+ test)
- Modify: `.gitignore` (add `.env.local` coverage as LVG, `dist`)

- [x] **Step 1:** Install dependencies with `npm install` from LVG's lists (no `altcha`). Report any version the cooldown refuses and any new transitive peer.
- [x] **Step 2:** `eslint.config.mjs`: LVG's rules, with the frame rule renamed: `src/pages/**`, `src/features/**`, `src/components/**` may not import `src/shell/**`; `fetch` only in `src/api/**`.
- [x] **Step 3:** `check-bundle.mjs` forbids `operaton.open-regels.nl`, `localhost:8081`, `demo:demo`. Run `npm run test:scripts`. Expected: PASS.
- [x] **Step 4:** Run `npm run lint`, `npm run typecheck`, `npm run check-format`, `npm run build`, `npm run check-bundle`. Expected: all pass; spec and plan pass Prettier (format them if not).
- [x] **Step 5:** After owner go-ahead, commit `chore: add front-end toolchain and supply-chain gates`.

### Task 2: API package

**Files:**

- Create: `api/package.json` (`"name": "pa-api"`, version `1.0.0`, `"type": "module"`, `"engines": { "node": ">=22" }`, `"main": "src/functions/*.js"`, scripts `test`, `test:dmn`, `deploy:dmn:test` (from Task 36), `lint:contract`), `api/package-lock.json`, `api/.npmrc` (`min-release-age=14`), `api/host.json`, `api/.funcignore`, `api/vitest.config.js` (excludes `test/dmn/**`), `api/vitest.dmn.config.js` (only `test/dmn/**`, timeout 30 s, no file parallelism: the files share one engine deployment), `api/.spectral.yaml`, `api/dependency-register.json`, `api/README.md` (LVG's shape), `api/CHANGELOG.md`
- Modify: root `package.json` scripts `test:api`, `lint:contract`, `test:dmn` delegate with `--prefix api`; `vite.config.js` excludes `api/**` from the root Vitest run

- [x] **Step 1:** `npm install --prefix api @azure/functions yaml` and dev `vitest @stoplight/spectral-cli ajv ajv-formats`.
- [x] **Step 2:** Ask the owner to download `https://static.developer.overheid.nl/adr/ruleset.yaml` to `api/.spectral.yaml` with a first comment line naming the URL and date.
- [x] **Step 3:** Run `npm run test:api` (no tests yet: passes with `--passWithNoTests`). Expected: PASS.
- [x] **Step 4:** After owner go-ahead, commit `chore(api): add API package`.

### Task 3: Engine spike: list in, context out

Proves the decision of 9 December ("one entry decision returning a context") on local Operaton 2.1.5 before the contract depends on it. Kept as a DMN test fixture.

**Files:**

- Create: `api/test/dmn/fixtures/spike.dmn`, `api/test/dmn/spike.test.js`, `api/test/dmn/engine.js`

**Interfaces:**

- Produces: `engine.js`: `engineConfig() → { baseUrl, user, password }` (from `OPERATON_BASE_URL`, default `http://localhost:8081/engine-rest`; credentials only for localhost); `deploy(name: string, files: {name, xml}[]) → Promise<void>` (deployment `pa-dmn-test-<name>`, `deploy-changed-only=true`; refuses any host but `localhost`, so tests never deploy to the public engine); `evaluate(key: string, variables: object) → Promise<object>` (returns the first result's output values, unwrapped).
- Produces: the variable format for a list of contexts, recorded in `dmn/README.md` and used by Task 10.

- [x] **Step 1: Write the failing test**

```js
test('a list of contexts goes in and one context comes out', async () => {
  await deploy('spike', [{ name: 'spike.dmn', xml: await readFixture('spike.dmn') }]);
  const uit = await evaluate('spike', {
    bronnen: [{ bruto: 12000 }, { bruto: 20000.5 }],
    peildatum: '2026-08-31',
  });
  expect(uit.resultaat).toEqual({
    aantal: 2,
    totaal: 32000.5,
    maandenNaPeildatum: 4,
    perBron: [12000, 20000.5],
  });
});
```

- [x] **Step 2:** Run `npm run test:dmn`. Expected: FAIL (no fixture). If Operaton is not on `localhost:8081`, ask the owner to start it.
- [x] **Step 3:** Write `spike.dmn`: one decision `spike` with a literal expression returning a context (`aantal: count(bronnen)`, `totaal: sum(bronnen.bruto)`, `maandenNaPeildatum: 12 - month of date(peildatum)`, `perBron: bronnen.bruto`). Try variable formats in this order and keep the first that passes: `{ type: 'Json', value: JSON.stringify(list) }`; `{ type: 'Object', value: JSON.stringify(list), valueInfo: { serializationDataFormat: 'application/json', objectTypeName: 'java.util.ArrayList' } }`.
- [x] **Step 4:** Run `npm run test:dmn`. Expected: PASS. If neither format passes, stop and ask the owner (the spec says to ask again).
- [x] **Step 5:** Record the format in `dmn/README.md` ("Passing inputs"). After owner go-ahead, commit `test(dmn): prove list input and context output on Operaton`.

### Task 3a: Supply-chain workflows

Deviation agreed with the owner on 10 December 2026: the supply-chain workflows move from Task 36 into Part 1, so every later pull request is checked from the start.

**Files:**

- Port from LVG: `.github/workflows/dependency-audit.yml`, `dependency-review.yml`, `sbom.yml`, `semgrep.yml`, `zizmor.yml` (with its `lockfile-review` and `lockfile-review-comment` jobs), `SECURITY-PIPELINE.md` (rewritten for PA: what runs where, the cooldown, the dependency register gate, the accepted dev-only advisories)

- [x] **Step 1:** Port the workflows with actions pinned by SHA, as LVG. Keep the job names that the rulesets will require: `audit` (zizmor), `scan` (Semgrep), `lockfile-review`. Drop everything for LVG's wireframes and feedback builds.
- [x] **Step 2:** `semgrep.yml` reads the secret `SEMGREP_APP_TOKEN`; the owner adds it to `open-regels/pa` (the builder cannot copy LVG's value). Until then the `scan` job reports a failure; it is not required yet.
- [x] **Step 3:** Run `npx zizmor .github/workflows` if it is available locally, and `npm run check-supply-chain`. Expected: no findings.
- [x] **Step 4:** After owner go-ahead, commit `ci: add supply-chain workflows`.

### Task 4: Ship Part 1

- [x] **Step 1:** Run every command in Global Constraints that exists now; show the output.
- [x] **Step 2:** After owner go-ahead, push `feat/tooling` and open the pull request; the owner merges.
- [x] **Step 3:** After the merge and once `audit`, `scan` and `lockfile-review` have each reported on `acc`, add them as required checks to the ruleset `acc supply-chain gate`, and `audit` and `scan` to `main promotion gate`, as LVG's.

---

## Part 1b: Deploy workflows and Azure

Branch: `ci/deploy` from `acc`. Deviation agreed with the owner on 10 December 2026: deployment moves forward from Part 8, so every later part's pull request gets a preview environment to review (runbook, "Review checklist for a preview"). The DMN and walkthrough jobs in CI stay in Part 8, because they need Parts 4 and 7.

### Task 4a: Azure Static Web Apps

**Files:**

- Create: `scripts/azure-pa-settings.sh` only if a write is blocked for the builder.

- [x] **Step 1:** Read LVG's Static Web App (`az staticwebapp show -n LVG-Demo-MO-acc -g RONL-Preproduction`) for SKU and region. Propose to the owner: `pa-acc` and `pa-stable` in `RONL-Preproduction`, West Europe, the same SKU; app settings `OPERATON_BASE_URL=https://operaton.open-regels.nl/engine-rest` on both, `PA_SCENARIOS=on` on `pa-acc` only; deployment tokens as the GitHub secrets `AZURE_STATIC_WEB_APPS_API_TOKEN_PA_ACC` and `AZURE_STATIC_WEB_APPS_API_TOKEN_PA_STABLE`. Wait for the owner's yes.
- [x] **Step 2:** Create them; confirm the settings with `az staticwebapp appsettings list`; set the secrets with `gh secret set`, never printing a token.
- [x] **Step 3:** Commit nothing (no files) unless the script was needed; then after owner go-ahead, commit `chore: add the Azure settings script`.

Done on 10 December 2026 after the owner's yes: `pa-acc` (Free, `ashy-meadow-0c10bad03.5.azurestaticapps.net`) and `pa-stable` (Standard, `purple-desert-0a65f5003.3.azurestaticapps.net`) in `RONL-Preproduction`, West Europe; settings confirmed; both tokens set as secrets. No script was needed.

### Task 4b: Deploy workflows

**Files:**

- Port from LVG: `.github/workflows/azure-lvg-acc.yml` → `azure-pa-acc.yml` (job name `Build and deploy ACC`), `azure-lvg-stable.yml` → `azure-pa-stable.yml` (job name `Build and deploy stable`), `close-preview-environments.yml` (PA's two apps only), `scripts/check-previews.sh`
- Modify: `package.json` (`check-previews`), `SECURITY-PIPELINE.md`

- [x] **Step 1:** Port with actions pinned by SHA, as LVG. Secrets as in Task 4a. The acc build and its previews set `VITE_SCENARIOS=aan`; the stable build does not. The build job runs the checks that exist (lint, typecheck, `npm test`, `npm run test:api`, `lint:contract`, `check-bundle`) before deploying.
- [x] **Step 2:** Run `npx zizmor .github/workflows` if available, and `npm run check-supply-chain`. Expected: no findings.
- [x] **Step 3:** After owner go-ahead, commit `ci: add the deploy workflows`.

### Task 4b2: Fixes for the checks that failed on pull request #2

Deviation agreed with the owner on 10 December 2026: on #2, `audit` failed because `strict-allow-scripts=true` refuses the Renovate validator's install scripts, and `lockfile-review` failed because both dependency registers were empty while #2 added every direct dependency.

**Files:**

- Modify: `.github/workflows/zizmor.yml` (the `renovate-config-validator` step runs `npx` with `--ignore-scripts`), `renovate.json` (drop LVG's Tailwind rule; the Azure deploy action rule points at PA's `SECURITY-PIPELINE.md`), `SECURITY-PIPELINE.md` (the deploy-action analysis, ported from LVG), `dependency-register.json`, `api/dependency-register.json`

- [x] **Step 1:** Fix the validator step and `renovate.json`; run the validator locally the way CI does (`npx --yes --ignore-scripts --package renovate@<CI's pinned version> renovate-config-validator --strict`). Expected: valid.
- [x] **Step 2:** Write one register entry per direct dependency in both registers, in the shape of LVG's `altcha` entry: the six criteria (maintained, maintainers, licence, release policy, footprint, alternatives as LVG names them) with evidence from npm and the source repository as of the assessment date, and the assessed version as locked. Run the gate the way CI does, with an empty base lockfile against each head lockfile. Expected: no blocks.
- [x] **Step 3:** After owner go-ahead, commit `ci: fix the Renovate validator and fill the dependency registers`.

### Task 4c: Ship Part 1b and first deploy

- [x] **Step 1:** Run the commands; show the output. After owner go-ahead, push `ci/deploy` and open the pull request; its preview deploys. Owner checks the preview (the placeholder page); owner merges; `acc` deploys to the default host of `pa-acc`.
- [x] **Step 2:** Once `Build and deploy ACC` has reported on `acc`, add it as a required check to `acc supply-chain gate`.

---

## Part 2: Contract

Branch: `feat/contract` from `acc`.

### Task 5: OpenAPI contract 1.0.0

**Files:**

- Create: `api/openapi.yaml`, `api/test/contract.js`, `api/test/examples.test.js`

**Interfaces:**

- Produces: `NieuweLijfrente` amounts are strings as typed (`"5.000,50"`), parsed by the API; every response amount is a number.
- Produces: operationIds `getOpenapi`, `getSituatie`, `listInkomsten`, `addInkomsten`, `bevestigInkomsten`, `listLoonheffingskorting`, `setLoonheffingskorting`, `getPrognose`. Schemas (Dutch names): `Situatie`, `Persoon`, `Gegeven` (`waarde`, `bron`, `peildatum`), `Inkomsten`, `Bron`, `NieuweLijfrente`, `Loonheffingskorting`, `LhkRij`, `LhkAntwoord`, `Prognose`, `Status`, `Reden`, `Inkomen`, `Saldo`, `OpbouwRegel`, `Scenario`, `KeuzeInstantie`, `Actie`, `Uitleg`, `Spoor`, `Probleem` (with `burgerActie`, optional `fouten: [{ veld, melding }]`).
- Produces: `test/contract.js`: `expectValidResponse(operationId, response)`, `examplesFor(operationId, status)`.

- [x] **Step 1: Write the failing test** `examples.test.js`: every response of every operation has at least one example, and each example validates against its schema; `NieuweLijfrente` has a request example.
- [x] **Step 2:** Run `npm run test:api`. Expected: FAIL.
- [x] **Step 3:** Write the contract (OAS 3.0.3, server `/api/v1`, `Accept-Language` enum `[nl]`, headers `Content-Language` and `API-Version` on every response, `X-PA-Sessie` and `X-PA-Scenario` request headers, responses 200/201/204, 400, 404, 406, 500, 503). Fields and examples exactly as the spec's "The API" and its JSON example, with Bram's figures from "Mock data" (balance `10635.49`, B `8555.97` and `519.88`, C `2658.87`/`2658.88`). Examples per status: `getPrognose` has `bram` (INDICATIEF) and `lh-ontbreekt` (NIET_BEREKENBAAR, no `prognose`, scenarios without amounts); `addInkomsten` 400 has `fouten`.
- [x] **Step 4:** Run `npm run test:api` and `npm run lint:contract`. Expected: PASS; no lint errors (the `servers-use-https` warning for the relative server is accepted, as LVG).
- [x] **Step 5:** After owner go-ahead, commit `feat(api): add OpenAPI contract 1.0.0`.

### Task 6: Ship Part 2

- [x] **Step 1:** Run the commands; show the output.
- [x] **Step 2:** After owner go-ahead, push `feat/contract` and open the pull request; the owner merges.

---

## Part 3: API with mock sources and sandbox

Branch: `feat/api` from `acc`.

### Task 7: Core request handling

**Files:**

- Port from LVG: `api/src/core/http.js`, `router.js`, `contract.js`, `scenario.js`, `session.js`, each with its test
- Create: `api/src/core/tijd.js` only if a handler needs the clock (the trace's `berekendOp`)

**Interfaces:**

- Produces: `handle({ method, path, headers, body, query }, env) → Promise<{ status, headers, body }>`; `problem(status, title, detail, burgerActie, fouten?)`; `resolveScenario(headers, env) → 'bram' | 'lhk-een' | 'lhk-onbekend' | 'lh-ontbreekt'` (default `bram`); `resolveSessie(headers) → uuid | 'gedeeld'`.

- [x] **Step 1: Write failing tests:** unknown path → 404 problem with `burgerActie`; `Accept-Language: en` → 406; every response has `Content-Language: nl` and `API-Version: 1.0.0`; `X-PA-Scenario: lh-ontbreekt` gives `bram` unless `env.PA_SCENARIOS === 'on'`; an unknown scenario gives `bram`; `X-PA-Sessie` not a UUID gives `gedeeld`.
- [x] **Step 2:** Run `npm run test:api`. Expected: FAIL.
- [x] **Step 3:** Port and adapt.
- [x] **Step 4:** Run. Expected: PASS.
- [x] **Step 5:** After owner go-ahead, commit `feat(api): add core request handling`.

### Task 8: Mock sources and scenarios

**Files:**

- Create: `api/src/mock/scenarios.js`, `api/src/sources/brp.js`, `svb.js`, `polis.js`, `belastingdienst.js`, `api/src/sources/gegevens.js`, `api/src/sources/gegevens.test.js`

**Interfaces:**

- Produces: `verzamelGegevens(scenario, sandbox) → Promise<Gegevens>` with `Gegevens = { persoon, bronnen, aanslag, context }`, the DMN input shape of the spec's "The model" (field names exactly as there); each value with its origin: `{ waarde, bron, peildatum, herkomst }` kept in a parallel `herkomst` map keyed `persoon.geboortedatum`, `bronnen[b-…].ingehoudenLh` and so on, for the trace.

- [x] **Step 1: Write failing tests:**

```js
test('bram: three sources from UWV, no lijfrente, peildatum 2026-08-31', async () => {
  const g = await verzamelGegevens('bram', leegSandbox());
  expect(g.bronnen.map((b) => [b.type, b.brutoGerealiseerd, b.brutoVerwacht, b.lhkStatus]))
    .toEqual([['AOW', 8300, 3700, 'JA'], ['PENSIOEN', 13850, 6150, 'JA'], ['PENSIOEN', 12500, 5500, 'JA']]);
  expect(g.bronnen.every((b) => b.peildatum === '2026-08-31')).toBe(true);
  expect(g.bronnen.map((b) => [b.ingehoudenZvw, b.verwachtZvw])).toEqual([[402.55, 179.45], [671.73, 298.27], [606.25, 266.75]]);
  expect(g.aanslag).toEqual({ box2: 0, box3: 0, aftrekposten: 0, voorlopigeAanslag: 0 });
  expect(g.persoon).toMatchObject({ geboortedatum: '1958-05-12', aowIngangsdatum: '2025-05-12', fiscalePartner: true, aowNormAlleenstaande: false, fiscaleWoonplaats: 'NL' });
});
test('lh-ontbreekt: Metabo has no withheld loonheffing, null not 0', …ingehoudenLh === null);
test('lhk-onbekend: Recycle Steel lhkStatus ONBEKEND', …);
test('lhk-een: 12000/23000/20000, LHK JA only at SVB, withholdings 0/4105.50/3570', …);
test('a lijfrente in the sandbox is added with herkomst BURGER and null verwachtLh/verwachtZvw', …);
test('a citizen LHK answer replaces the source status and its herkomst becomes BURGER', …);
test('no BSN anywhere: JSON of every scenario has no 9-digit number', …);
test('returned objects are copies', …);
```

Holiday allowance per source (D13): 900, 1550, 1500. Payer ids (D09) fictional, never in API responses.

- [x] **Step 2:** Run. Expected: FAIL.
- [x] **Step 3:** Implement. `lhk-een` delivers its own realised and expected splits; they only have to add up to each annual amount.
- [x] **Step 4:** Run. Expected: PASS.
- [x] **Step 5:** After owner go-ahead, commit `feat(api): add mock sources and scenarios`.

### Task 9: The sandbox

**Files:**

- Create: `api/src/sandbox/store.js`, `api/src/sandbox/store.test.js` (port the cap from LVG's `api/src/resources/toestemmingen.js`, `MAX_BEWAARD = 1000`)

**Interfaces:**

- Produces: `createStore({ max = 1000 }) → { lees(sessie, scenario) → Sandbox, voegLijfrenteToe(sessie, scenario, invoer) → Bron, bevestigCompleet(sessie, scenario), zetLhk(sessie, scenario, bronId, status) }`; `Sandbox = { lijfrentes: Bron[], compleetBevestigd: boolean, lhkAntwoorden: Record<bronId, 'JA'|'NEE'|'ONBEKEND'> }`. Bron ids for added sources are random `b-` plus 4 base36 characters.

- [x] **Step 1: Write failing tests:** sessions are separate; scenarios within one session are separate; the 1.001st session drops the oldest; `gedeeld` is a session like any other; returned objects are copies.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat(api): add the sandbox per tab`.

### Task 10: Operaton client, input, trace

**Files:**

- Create: `api/src/operaton/client.js` (+ test, mocked `fetch`), `api/src/operaton/invoer.js` (+ test), `api/src/rekenen/spoor.js` (+ test), `api/src/rekenen/prognose.js` (+ test)

**Interfaces:**

- Consumes: `Gegevens` (Task 8); the variable format (Task 3).
- Produces: `evaluatePrognose(invoer, { baseUrl, user, password, fetch }) → Promise<Uitkomst>` (10 s timeout, throws on non-2xx or a result without `status`; see the deviation below for the built interface); `getDecisionVersion(cfg) → Promise<{ versie: number, definitieId: string }>` (decision key `pa_prognose_2026`; cached in `createOperatonClient`); `toVariables(gegevens, { instantie }) → object`; `berekeningId(invoer, versie, parametersetId) → string` (`pa-2026-` + first 8 hex of SHA-256 over canonical JSON with sorted keys); `berekenPrognose(gegevens, { instantie }, deps) → Promise<{ uitkomst, spoor }>`. `Uitkomst` is the DMN result context of Task 17.

- [x] **Step 1: Write failing tests:** credentials only sent to `localhost:8081`; a 500 or a result without `status` throws an error whose message carries no request data; a timeout throws; `berekeningId` is equal for equal inputs in a different key order and differs when one amount differs; `berekenPrognose` puts `invoer`, `regelversie`, `parameterset` (from `uitkomst.parameters`), `tussenresultaten` and `status` in the trace; `berekendOp` is not part of the id; `null` inputs reach the variables as `null`.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat(api): add the Operaton client and the trace`.

**Deviation agreed 10 December 2026 (Task 10):** `evaluatePrognose` evaluates by the `definitieId` that `getDecisionVersion` cached (the cache is dropped on a 404), not by the key, so the trace and `berekeningId` always name the version that computed the result. Payer ids reach the DMN, the hash and the trace as per-calculation aliases (`P1`, `P2`, …); the real ids stay inside the API. Missing inputs and null decision outcomes appear in the trace as `null` (contract 1.0.1: `invoer[].waarde` and `tussenresultaten[].uitkomst` nullable). Engine errors carry the error type and engine code only, never the engine message. Client interface as built: `createOperatonClient(cfg)` holds the version cache per instance and is what `berekenPrognose(gegevens, { instantie }, { client, … })` uses; its `evaluatePrognose(variables)` returns `{ uitkomst, regelversie }`. The module-level `evaluatePrognose(variables, cfg)` reads the version on every call (no cache). `evaluateDefinition(variables, definitieId, cfg)` evaluates one version. Variables come from `toInvoer(gegevens, { instantie })` → `alsVariabelen(invoer)` (`toVariables` does both). `invoerUitSpoor(spoor.invoer)` rebuilds the plain decision input from a trace; `alsVariabelen` turns it into variables (Task 18 replay).

### Task 11: Resources for screens 1b to 3

**Files:**

- Create: `api/src/resources/situatie.js`, `inkomsten.js`, `loonheffingskorting.js`, each with a test; `api/src/mock/teksten.js`

**Interfaces:**

- Consumes: Tasks 7–10. Each resource calls `berekenPrognose` once for its rule texts (F01–F03, F11); when Operaton fails it still answers 200 with the data and the text `Deze uitleg is nu niet beschikbaar.`.
- Produces: handlers for `getSituatie`, `listInkomsten`, `addInkomsten`, `bevestigInkomsten`, `listLoonheffingskorting`, `setLoonheffingskorting`; `teksten.js` exports texts keyed by code (`F01.binnen`, `F02.aow`, `F11.signaal`, status reasons, missing items, actions), as functions of the values they show, in the spec's exact Dutch.

- [x] **Step 1: Write failing tests** per handler and scenario, each response checked with `expectValidResponse`: `bram` lists three sources at `€ 50.000`, `validatiestatus` `ACTUEEL`, action `inkomsten-toevoegen`; after `addInkomsten` with the walkthrough values the list has four sources, the lijfrente `DOOR_U_OPGEGEVEN`, total `55000`; `lh-ontbreekt` shows Metabo `ONVOLLEDIG` with `Ingehouden loonheffing ontbreekt.`; `addInkomsten` answers 400 with `fouten` for: empty `naam`, missing `brutoJaar`, negative amounts, `alOntvangen` above `brutoJaar`, an amount that is not a Dutch euro amount (`abc`, `5.0.0`), an unknown `lhkStatus`; the amounts arrive as the strings the citizen typed and the API parses them (`5000`, `5000,50`, `5.000,50` and `€ 5.000` give 5000 and 5000.5), so the front end converts nothing; nothing is stored then; `setLoonheffingskorting` for `b-nope` → 404; F11 signal text for `bram` names 3; `lhk-onbekend` adds `Bij Recycle Steel BV weten we het niet. Misschien staat de korting daar ook aan.`; Operaton mocked to fail → 200 with the fallback text.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat(api): add situation, income and loonheffingskorting resources`.

**Deviations ruled 10 December 2026 (Task 11):** `listInkomsten` does not call the engine: the contract's `Inkomsten` has no rule text, and `validatiestatus` (`ACTUEEL`, `ONVOLLEDIG`, `DOOR_U_OPGEGEVEN`) is a per-source data-completeness label derived from which delivered items are present (spec screen 2), not F12. The fiscal partner (D20) is delivered by the mock Belastingdienst, as spec screen 1b and the contract show; the spec's Mock data source table, which listed D20 under BRP, is corrected to match (owner, 10 December 2026). A self-declared lijfrente gets `ingangsdatum` `2026-01-01` (its amounts cover 2026), `einddatum` null and `bijzondereUitkeringen` 0 (O1: monthly, no special payments). The resources read the DMN outputs `F01.binnenScope` with a reason code (provisionally `NIET_IN_NEDERLAND` for a fiscal residence outside the Netherlands), `F02`, and `F11.onbekend` as a list of `bronId`s; Tasks 16 and 17 deliver those names and shapes. The sandbox is capped at 10 lijfrentes per session and scenario; beyond that the generic 400.

### Task 12: The forecast resource

**Files:**

- Create: `api/src/resources/prognoses.js` (+ test)
- Modify: `api/src/mock/teksten.js`

**Interfaces:**

- Consumes: Tasks 8–11.
- Produces: handler `getPrognose` mapping `Uitkomst` to `Prognose`: `status` with reason texts; `inkomen`; `prognose` only when the status is not `NIET_BEREKENBAAR`; `uitleg` (four steps, with or without amounts); `scenarios`; `keuzeInstanties` (every source; `standaard` from the DMN); `acties` (codes from the DMN, texts and links from `teksten.js`; links to belastingdienst.nl information pages); `spoor`.

- [x] **Step 1: Write failing tests** with Operaton mocked by a fixture result per scenario (`api/test/fixtures/uitkomst-*.json`, written from the spec's figures; Task 19 replaces them with real engine output): `bram` → INDICATIEF, two reasons, balance `10635.49`, rows summing to it; `?instantie=b-nope` → 404; year `2025` → 404 with `Voor dit jaar kunnen we nog geen prognose maken.`; `lh-ontbreekt` → no `prognose`, no amount in `uitleg` or `scenarios` (assert: no number in those sections' JSON except `termijnen`), missing item text for Metabo; Operaton failure → 503 `De berekening is nu niet beschikbaar` / `Probeer het over een paar minuten opnieuw.`; every response valid against the contract.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat(api): add the forecast resource`.

**Deviation agreed 10 December 2026 (Task 12):** the forecast resource maps only. Its tests compare each response with the contract example except `spoor`, whose texts are checked verbatim (Task 18 renews the trace examples from engine output). Scenario A carries its text only when `F11.signaal` is true. A deduction shown as a negative `opbouw` row is presentation. The figures it needs come from the DMN outputs added to Task 17.

### Task 13: Azure entry and the dev/preview plugin

**Files:**

- Port from LVG: `api/src/functions/lvg.js` → `api/src/functions/pa.js` (+ test), `vite/lvgApiPlugin.js` → `vite/paApiPlugin.js` (+ test; passes only `OPERATON_`, `PA_` and `LDE_` settings), `public/staticwebapp.config.json` (`platform.apiRuntime: "node:22"`, LVG's CSP and headers)
- Modify: `vite.config.js`

- [x] **Step 1: Write failing tests** as LVG's for the adapter and the plugin, with `PA` names.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat(api): serve the API on Azure and in Vite`.

**Note from Task 11:** the Azure entry and the Vite plugin pass the app settings as `env` to `handle(request, env)`; without them the router uses `{}` (scenario header ignored, local Operaton defaults).

**Rulings from the Part 3 final review, 10 December 2026:** the hosts pass the query string to `handle`. Scenario B's default payer is the DMN's: the API sends `scenarioBInstantie: null` when the citizen made no choice, and the DMN computes B for `scenarioBInstantie` or, when null, its own `standaardInstantie` (Task 17 accepts null). Screen 2's totals are the sums of the sources as found, before deduplication: they describe the list shown; the forecast's income comes from F04. When F01 says out of scope, the DMN's `acties` holds `vraag-advies-belastingdienst` and `getSituatie` maps it (Tasks 16 and 17 deliver it). The DMN always delivers `scenarios.B.nietMeegerekend` (an empty list when none), emits only action codes `teksten.js` knows (screen 1b falls back, the forecast answers 503 otherwise; screen 8 may show `vraag-advies-belastingdienst` too), and Task 17 adds the texts for missing items about the person (D02–D07, no `bronId`), which `vraag-ontbrekende-gegevens-op` must then name.

### Task 14: Ship Part 3

- [x] **Step 1:** Run the commands; show the output.
- [x] **Step 2:** After owner go-ahead, push `feat/api` and open the pull request; the owner merges.

---

## Part 4: DMN and Operaton

Branch: `feat/dmn` from `acc`. Each DMN task writes its DMN tests first (`api/test/dmn/*.test.js`, against the engine of `engine.js`), validates with the LDE before deploying locally, and shows the validator summary in its report.

### Task 15: Validation and local deployment scripts

**Files:**

- Create: `scripts/validate-dmn.sh`; port and adapt `scripts/deploy-dmn-local.sh`, `scripts/evaluate-dmn-local.sh` from LVG (deployment name `pa-dmn`; `evaluate` prints Bram's scenario A, B and C figures)
- Modify: root `package.json` (`"validate:dmn": "bash scripts/validate-dmn.sh"`), `dmn/README.md`

**Interfaces:**

- Produces: `validate-dmn.sh [file…]` (default every `dmn/*.dmn`; exit 0 only when every file is `valid: true`; exit 1 on `valid: false` or a parse error; exit 2 on a non-200 or an unreachable LDE, printing `Start de Linked Data Explorer op localhost:3001 en probeer het opnieuw.`). `deploy-dmn-local.sh` runs it first and deploys nothing on a non-zero exit.

- [x] **Step 1:** Write the script; output per file: `OK` or `FOUT`, then per layer each issue as `[severity] CODE message (line:column)`, then the summary.
- [x] **Step 2:** Check by hand against the LDE, and show the output: `bash scripts/validate-dmn.sh api/test/dmn/fixtures/spike.dmn` (prints the result); a file containing `<definitions/>` (exit 1, `BASE-NS`); `LDE_BASE_URL=http://localhost:3999/v1` (exit 2 with the message). If the LDE is not running, ask the owner to start it.
- [x] **Step 3:** After owner go-ahead, commit `feat(dmn): validate with the Linked Data Explorer before deployment`.

### Task 16: Parameters, scope, qualification, deduplication, income

**Files:**

- Create: `dmn/pa_prognose_2026.dmn` (decisions `parameters_2026`, `belastingplicht_en_scope`, `tariefgroep`, `kwalificatie_inkomstenbronnen`, `voorheffingen`, `belastbaar_inkomen`), `api/test/dmn/inkomen.test.js`, `api/test/dmn/invoer.js` (builds DMN inputs from `verzamelGegevens` for a scenario, so DMN tests use the same mock as the API)

**Interfaces:**

- Produces: `parameters_2026` as the spec's "Parameter set 2026.1" (id `2026.1`, `bevestigd: false`, each value with `bron` URL and `status`); decision outputs with the names in the spec's "Decisions" table.

- [x] **Step 1: Write failing tests:** F01 `binnenScope` true for `bram`, false for `fiscaleWoonplaats: 'BE'` and for `belastingjaar: 2025` (T12) with reason codes; F02 `eersteSchijfGrens` 38883 for 1958-05-12 and 41123 for 1945-12-31, `aowHeelJaar` true for AOW on 2025-05-12 and false for 2026-03-01; F03 `box` 1 for AOW, PENSIOEN, LIJFRENTE and `arbeidsinkomen` true only for LOON; F09 T09: two records with the same `inhoudingsplichtigeId` and type and overlapping periods count once, the UWV one kept, the other in `vervallen` with reason `DUBBELE_AANLEVERING`; F09 estimates a BURGER source's expected LH as `598 × 1650 / 3350 = 294.54` and Zvw `80.03`; F04 `verzamelinkomen` 55000 for `bram` with the lijfrente, 50000 without.
- [x] **Step 2:** `npm run test:dmn`. Expected: FAIL.
- [x] **Step 3:** Model the decisions. `npm run validate:dmn` then `bash scripts/deploy-dmn-local.sh`.
- [x] **Step 4:** `npm run test:dmn`. Expected: PASS.
- [x] **Step 5:** After owner go-ahead, commit `feat(dmn): add parameters, scope, qualification and income`.

**Deviation agreed 10 December 2026 (from Task 10 review):** `parameters_2026` returns the shape of the contract's `Spoor.parameterset`: `{ id, bevestigd, waarden: [{ code, waarde, eenheid, bronnen: [{ code, titel, url? }], status }] }`, one entry per number, percentages as fractions or as the contract's examples write them (one convention, the contract's), `status` in upper case.

**Note from Task 11:** F12 does not count D08 or D13 as missing for a self-declared lijfrente (its `einddatum` is null, its `bijzondereUitkeringen` 0); F01 names its out-of-scope reason codes (the API reads `NIET_IN_NEDERLAND` provisionally); F11 delivers `onbekend` as a list of `bronId`s.

**Deviation agreed 10 December 2026 (Task 16, T09):** the DMN inputs carry no delivery channel, so F09 cannot name "the UWV one". It keeps a source-delivered record over a self-declared one, then the first in input order; in the mock that is always the UWV record. A delivery-channel field is left for later: issue #13.

**Deviation agreed 10 December 2026 (Task 16, F04):** a missing D17, D18 or D19 (box 2, box 3, deductions) is left out of F04's sums and named in `F04.weggelaten`; the sums are not presented as complete. Condition: Task 17's F12 turns every `weggelaten` item into an `ontbrekend` code and reason, with its text in `teksten.js`, so the status is never better than INDICATIEF and the citizen sees what is missing.

**Deviation agreed 10 December 2026 (Task 16, credit split):** `parameters_2026` does not list the spec's two "Credit split, AOW age" rows (8,10 / 17,85 and 9,75 / 17,85); the contract's units are EURO and PROCENT, and a rounded percentage would not be exact. The DMN derives the split from the rate rows (tax 8,10 %; Anw 0,10 % and Wlz 9,65 %; bracket 1 at 17,85 %), and those rows name BD-hk among their sources, so the trace still shows the derivation, `TE_BEVESTIGEN` (open question 9).

**Note for Task 17 (from the Task 16 review):** F12 gives NIET_BEREKENBAAR for any total it reports as null (for example, a self-declared source with realised gross € 0 makes F09's totals null though no input is missing). The Zvw bijdrage-inkomen is taken before D19 deductions (persoonsgebonden aftrek does not lower it); a DMN test pins this.

### Task 17: Tax, credits, Zvw, balance, signal, status, actions

**Files:**

- Modify: `dmn/pa_prognose_2026.dmn` (decisions `belasting_box1`, `algemene_heffingskorting`, `ouderenkorting`, `alleenstaandeouderenkorting`, `arbeidskorting`, `toepasbare_heffingskortingen`, `bijdrage_zvw`, `verwacht_saldo`, `meervoudige_loonheffingskorting`, `berekeningsstatus`, `acties`, entry `pa_prognose_2026`)
- Create: `api/test/dmn/belasting.test.js`, `api/test/dmn/scenarios.test.js`, `api/test/dmn/status.test.js`

**Interfaces:**

- Produces: the entry result context `Uitkomst`:

```
{ parameters, F01, F02, F03, F04, F05, F06, F07, F08, arbeidskorting, toepasbareKortingen, zvw,
  F09: { A, B }, scenarios: { A, B, C }, F11, F12: { status, redenen, ontbrekend }, acties: [code],
  standaardInstantie }
```

Each scenario: `{ jaarheffing, kortingen, zvwVerschuldigd, ingehoudenLh, ingehoudenZvw, voorlopigeAanslag, saldo, soort }` plus B `{ instantie, extraInhoudingPerMaand, nietMeegerekend: [bronId] }` and C `{ voorlopigeAanslag, termijnen, termijnbedrag, laatsteTermijn }`. Every amount rounded to cents half up; totals summed from rounded parts.

- [x] **Step 1: Write failing tests:**

```js
test.each([[29000, 1556.0, 2067.0], [50000, 908.57, 1467.3], [55000, 748.82, 717.3], [60000, 589.07, 0.0]])(
  'golden values at %d', async (v, ahk, ok) => { … expect([uit.F06.nominaal, uit.F07.nominaal]).toEqual([ahk, ok]); });
test('bram A: 12994.16 − 1466.12 + 2667.50 − 892.54 − 2667.51 = 10635.49, BIJBETALEN', …);
test('bram B at SVB: extra 519.88 a month (274.44 + 245.44), balance 8555.97', …);
test('bram C: 4 terms of 2658.87, last 2658.88, saldo 0 NIHIL', …);
test('lhk-een: balance 3852.54, no signal', …);
test('lhk-onbekend: aantalJa 2, onbekend [Recycle Steel], B nietMeegerekend contains it', …);
test('status: bram INDICATIEF with PARAMETERS_TE_BEVESTIGEN and BURGEROPGAVE; without confirmation also COMPLEETHEID_NIET_BEVESTIGD', …);
test('status: lh-ontbreekt NIET_BEREKENBAAR, ontbrekend [{ code: D14, bronId: Metabo }], no scenario amounts', …);
test('T10: aowNormAlleenstaande true gives AOK 540; null gives 0 and INDICATIEF', …);
test('born 1945-12-31: first bracket limit 41123 in F05', …);
test('a refund gives soort TERUGKRIJGEN and C gives no assessment', …);
test('acties for bram: controleer-loonheffingskorting, overweeg-voorlopige-aanslag, bereken-later-opnieuw; for lh-ontbreekt: vraag-ontbrekende-gegevens-op, bereken-later-opnieuw', …);
```

- [x] **Step 2:** Run. Expected: FAIL.
- [x] **Step 3:** Model, validate, deploy locally.
- [x] **Step 4:** Run. Expected: PASS. If the engine's figures differ from the spec's, stop and ask; do not change a test to match the engine.
- [x] **Step 5:** After owner go-ahead, commit `feat(dmn): add tax, credits, Zvw, balance, signal, status and actions`.

**Deviation agreed 10 December 2026 (from Task 12):** `Uitkomst` also delivers: per scenario `ingehouden` (LH plus Zvw withheld and expected, the F10 output the spec names); in `F04` the gross totals after F09's deduplication, `totaalBruto`, `alOntvangen`, `nogVerwacht` and per source `heelJaar` (keyed by `bronId`); in `F11` the list `ja: [bronId]` next to `aantalJa` and `onbekend`; and `F12.redenen` as `{ code, bronId? }`, the `bronId` present for a reason about one payer (`LHK_ONBEKEND`). Per source the yearly amount is `F04.bronnen: [{ bronId, heelJaar }]` (like `F03.bronnen`), and F04 is delivered under `NIET_BEREKENBAAR` too when only D14 or D15 is missing. F03 adds `alleBox1` (the API maps its text from that flag, not by comparing sources). Every code the DMN emits (status reasons, missing items for D02–D07, D09–D15, actions, parameter codes) lands with its text in `api/src/mock/teksten.js` in the same commit; the forecast answers 503 for a code without a text.

**From the Task 16 review (10 December 2026):** F12 also treats as missing: no income source at all (`totaal([])` is 0 in F04 and F09; report D05/D06, never a zero forecast), and a null `belastingjaar` (F01 is then null and F09 does not deduplicate). The entry context maps under `F09.A`/`F09.B` only `totaalLh`, `totaalZvw`, `vervallen` and `aannames`, not `bronnenNaOntdubbeling`, so the trace does not repeat every input record. Known limit: `belastbaarInkomenBox1` is not floored when D19 exceeds box 1 (the spec gives no rule); a negative value is passed on as is.

**Decision 10 December 2026 (owner, saldo sign):** per scenario F10 delivers `saldo` signed (`jaarheffing` minus `ingehouden`; a refund is negative), which the breakdown's SALDO row shows so the rows always add up, plus `soort` (`BIJBETALEN`, `TERUGKRIJGEN`, `NIHIL`) and `saldoBedrag` (the amount, never negative), which the API puts into the contract's `Saldo` as `{ soort, bedrag }` without computing. The sum test gains a TERUGKRIJGEN case.

**Decision 10 December 2026 (owner, D22):** when D22 is missing, F12 gives INDICATIEF and names D22 in `ontbrekend`; F10 leaves it out of the balance and delivers it as null. Contract 1.1.0 (minor) makes the breakdown's VOORLOPIGE_AANSLAG row amount (`OpbouwRegel.bedrag`) nullable, with the example `voorlopige-aanslag-onbekend`, and requires only `bronId` and `naam` per source in the income breakdown (for M2 below); the API passes the null on, and the forecast answers 200. Scenario C's `voorlopigeAanslag` is the new assessment and stays a number.

**Rulings from the Task 17 review (10 December 2026):** `vraag-ontbrekende-gegevens-op` fires for any missing item, as the Part 3 ruling says; its text names the payers for items with a `bronId` and has a variant for items about the person (proposed copy, B1 review), and an API test with a mixed list answers 200. Under NIET_BEREKENBAAR a source whose `heelJaar` is null is listed without its yearly amount. `AOW_NIET_HEEL_JAAR` gets `vraag-advies-belastingdienst` (as out of scope, R37) instead of only `bereken-later-opnieuw`. Builder's call, implied by O5 but not stated: scenario B credits (AHK + OK) / 12 a month at the chosen payer. Known limit: a `scenarioBInstantie` naming a record F09 dropped switches the credit off at every payer; it cannot reach the API until double deliveries do (issue #13).

### Task 18: The BEREKEND path and the replay test

**Files:**

- Create: `api/test/dmn/berekend.test.js`, `api/test/dmn/replay.test.js`, `api/test/dmn/traces/{bram,lhk-een,lhk-onbekend,lh-ontbreekt}.json`, `api/test/dmn/testkopie.js`
- Modify: `api/test/fixtures/uitkomst-*.json` (replaced by real engine output), `dmn/README.md` (decisions, the parameter set with URLs, errata E1–E10, validation results)

**Interfaces:**

- Produces: `testkopie(xml) → xml` (renames the entry and every decision id with suffix `_test`, sets only `bevestigd` to `true`; asserts the original contains exactly one `bevestigd` literal).

- [x] **Step 1: Write failing tests:** with the test copy, all sources `BRON`, the list confirmed and no ONBEKEND → `BEREKEND`; the same with a self-declared source → `INDICATIEF`. Replay: for each stored trace, `alsVariabelen(invoerUitSpoor(spoor.invoer))` evaluated against the engine (the stored `regelversie.definitieId`, or the current version after a deliberate renewal) gives equal `tussenresultaten`, `status` and `berekeningId`.
- [x] **Step 2–4:** Run (FAIL), implement, generate the traces once from the engine (a script in the test file guarded by `UPDATE_TRACES=1`), run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `test(dmn): add the BEREKEND path and trace replay`.

**Note from Task 16 (10 December 2026):** the parameter set now carries full URLs for BD-box1, BD-zvw, BD-premies and BD-ahk, and BD-hk among the sources of the four bracket-1 rate rows. Contract first: `api/openapi.yaml`'s parameter example and then `api/test/fixtures/uitkomst-bram.json` take them over (a patch version), and `api/test/dmn/inkomen.test.js`'s fixture-equality test then compares `url` and BD-hk again (it skips them until then). `dmn/README.md` records the engine finding: a recursive function inside a context silently returns null on Operaton 2.1.5.

**Decision 10 December 2026 (owner, trace under NIET_BEREKENBAAR):** under NIET_BEREKENBAAR the trace leaves out the rows of the rules that produce amounts, F04 to F10, and shows only F01, F02, F03, F11 and F12 ("no calculated amount anywhere"; the contract example already omits them). The trace keeps the complete DMN input, so the replay still holds; it leaves out the same rows every time. `spoor.js` applies it; the renewed examples and fixtures follow.

### Task 19: Public deployment

**Files:**

- Create: `scripts/deploy-dmn-public.sh` (new; LVG has none)

- [x] **Step 1:** Write it: `set -euo pipefail`, `--dry-run`, runs `validate-dmn.sh` first, deploys `dmn/*.dmn` to `https://operaton.open-regels.nl/engine-rest` as deployment `pa-dmn` with `deploy-changed-only=true`, no credentials, then prints the deployed version and definition id of `pa_prognose_2026`. `--evaluate` deploys nothing and evaluates Bram on the deployed key. `npm run test:dmn` never runs against the public engine: `engine.js` refuses any host but `localhost`. Show `bash scripts/deploy-dmn-public.sh --dry-run`.
- [x] **Step 2:** Check `GET https://operaton.open-regels.nl/engine-rest/version`; if it differs from 2.1.5, tell the owner before CI pins the container (Task 35).
- [x] **Step 3:** After owner go-ahead, commit `feat(dmn): add the public deployment script`.
- [x] **Step 4:** Owner runs `bash scripts/deploy-dmn-public.sh` with the LDE running. The builder then runs `bash scripts/deploy-dmn-public.sh --evaluate`, which deploys nothing and only evaluates the deployed `pa_prognose_2026` for Bram (scenarios A, B, C) and prints the figures; they must equal the spec's. The builder records version, definition id and the validation summary in `dmn/README.md`. After owner go-ahead, commit `docs(dmn): record the public deployment`.

**Deviation agreed 10 December 2026 (Task 19, credentials):** the public engine answers reads (deployments, decision definitions) without a login, but `/version` answers 401 (`Basic realm="default"`), and deploying most likely needs a login too, as for the RONL Business API and the Linked Data Explorer. The script therefore reads `OPERATON_PUBLIC_USERNAME` and `OPERATON_PUBLIC_PASSWORD` (renamed after the Part 4 final review; first `OPERATON_USERNAME` and `OPERATON_PASSWORD`) from the owner's environment, sends them only to `https://operaton.open-regels.nl` and only for the deployment and the version (which the owner's run prints, for Step 2), stores and prints neither, and stops before validating when they are absent. `--evaluate` and the PA API stay without credentials.

**Step 2 result (10 December 2026):** the public engine runs Operaton 1.0.0, the local one 2.1.5. The owner confirmed this is correct: the PA decisions move to a dedicated `acc.operaton.open-regels.nl` with the same version as the local engine, so Task 36 pins CI to the local version (2.1.5). Bram's figures are identical on both.

**Rulings from the Part 4 final review (10 December 2026).** Owner decisions: scenario B's `extraInhoudingPerMaand` stays signed for the breakdown and gains `extraInhoudingSoort` (`MEER`, `MINDER`; `GEEN` for 0, like `NIHIL`) and `extraInhoudingBedrag` (never negative), as for the balance (contract addition within the unreleased 1.1.0; the copy for "less" is proposed, B1 review); a self-declared source with `alOntvangen` 0 makes F12 name D14 for its `bronId` (NIET_BEREKENBAAR, the existing action and text) instead of the bare `UITKOMST_ONVOLLEDIG`; the public script reads `OPERATON_PUBLIC_USERNAME` and `OPERATON_PUBLIC_PASSWORD`, so the local engine's `OPERATON_USER` and `OPERATON_PASSWORD` never carry the public secret. Builder's rulings: DMN tests deploy under their own decision keys, never `pa_prognose_2026`, and the validated model is redeployed locally once; the `getPrognose` example for lhk-onbekend (R21) is generated from engine output; a static test checks that every code and action in the DMN has its text; under NIET_BEREKENBAAR the API accepts a null `standaardInstantie` (no income source → D05, never a 503); INDICATIEF with only optional items missing has `ontbrekend` as its explanation (no extra reason code). Known limits, for when real sources arrive: a source without a type gives `alleBox1: false` beside D06; `LOON` has no text in `SOORT` yet. The B texts say "Vanaf september" verbatim from the spec, right only for the mock's peildatum of 31 August; when the peildatum can vary, the month comes from the DMN. Task 34 expects `COMPLEETHEID_NIET_BEVESTIGD` for lhk-een too while the list is unconfirmed. The move of the PA decisions to `acc.operaton.open-regels.nl` (owner) changes the public script's target and the acc app setting `OPERATON_BASE_URL`; Task 39 checks it.

### Task 20: Ship Part 4

- [x] **Step 1:** Run the commands including `npm run test:dmn` and `npm run validate:dmn`; show the output.
- [ ] **Step 2:** After owner go-ahead, push `feat/dmn` and open the pull request; the owner merges.

---

## Part 5: Front end and shell

Branch: `feat/shell` from `acc`.

### Task 21: API client, schemas, format, shared components

**Files:**

- Port from LVG and adapt: `src/api/client.ts` (+ test), `src/api/schemas.ts` (+ test against every contract example), `src/lib/format.ts` (+ test), `src/test/` helpers (axe, render with router), `src/styles/global.scss`
- Create: `src/api/operaties.ts` (one function per operationId), components `PageTitle`, `StapIndicator`, `ContentCard`, `BronKaart`, `StatusLabel`, `DataList`, `Tabel`, `Voortgang`, `Melding`, `KnopLink`, `LoadState`, `ErrorState`, each with an SCSS module and a test with axe

**Interfaces:**

- Produces: `getSituatie()`, `listInkomsten()`, `addInkomsten(body)`, `bevestigInkomsten()`, `listLoonheffingskorting()`, `setLoonheffingskorting(bronId, status)`, `getPrognose(instantie?)`, each `Promise<T>` validated with zod, throwing `ApiError { status, title, burgerActie, fouten? }`; `nieuweSessie()`, `gekozenScenario()`; `formatBedrag(n) → '€ 12.994,16'` (whole amounts as `€ 55.000`), `formatDatum('2026-08-31') → '31 augustus 2026'`.

- [x] **Step 1: Write failing tests:** each schema parses every contract example and rejects one with a missing required field; the client sends `X-PA-Sessie` and `X-PA-Scenario`, turns a problem response into `ApiError` with `fouten`; `formatBedrag(10635.49)` is `€ 10.635,49`, `formatBedrag(55000)` is `€ 55.000`, `formatBedrag(-1466.12)` is `− € 1.466,12`; `Voortgang` renders a `meter` with `value` and `max` and the amount as text; `StatusLabel` has its text (axe passes, no colour-only meaning).
- [x] **Step 2–4:** Run `npm test` (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the API client, schemas and shared components`.

**Decision 10 December 2026 (owner, tab title):** the tab title is `[Paginatitel] - ACC - Persoonlijke Assistent` on acc and `[Paginatitel] - Persoonlijke Assistent` on the stable site (WCAG 2.4.2); without a page title, and in `index.html`, `ACC - Persoonlijke Assistent` or `Persoonlijke Assistent`. The marker comes from the acc build, as in LVG: `.github/workflows/azure-pa-acc.yml` sets `VITE_SITE_URL: https://acc.pa.open-regels.nl`, and both the built `index.html` and `PageTitle` take the marker from it, so every acc build shows it on any host (the Azure address, the previews) and the stable build never does (owner, 10 December 2026). Rulings from the Task 21 review: `StatusLabel` takes the status code and its text, one exhaustive typed map picks the tone; `format.ts` offers always-cents formatting; zero gets no sign: screen 5's `Voorlopige aanslag betaald` row reads `€ 0,00` (owner, 10 December 2026; the spec's table is corrected).

### Task 22: Router and shell

**Files:**

- Create: `src/routes.tsx` (+ `src/routes.test.tsx`), `src/shell/Shell.tsx`, `TestBand.tsx`, `ScenarioKeuze.tsx`, `OpnieuwBeginnen.tsx` (port), `Header.tsx`, `Footer.tsx`, `SkipLink.tsx`, SCSS modules, tests; `src/pages/AccountPage.tsx`, `src/pages/NietGevondenPage.tsx`
- Modify: `vite.config.js` (`VITE_SCENARIOS`, the build line from `VITE_BUILD_*` as LVG)

**Interfaces:**

- Produces: the routes of the spec's "Information architecture" (pages after Part 5 are stubs with their H1); focus to the H1 after navigation; `STAPPEN` (step number and name per route) for `StapIndicator`.

- [x] **Step 1: Write failing tests:** the skip link is first in the tab order and moves focus to `main`; `Opnieuw beginnen` writes a new session and navigates to `/`; the scenario switch renders only when `VITE_SCENARIOS === 'aan'` and a change navigates to `/`; the band shows `lokale build` locally; `Mijn account` page has the spec's copy; an unknown route shows `Deze pagina bestaat niet`; axe passes on the shell.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the router and the PA shell`.

**Deviation agreed 10 December 2026 (Task 22, error screen):** the plan had no route error screen, while Tasks 27 and 29 and the spec's "Shared states" need one. Task 22 ports LVG's `RouteFout` as a pathless error child inside the shell route (header, footer and skip link stay): H1 the API's `title`, its `burgerActie`, and `Probeer opnieuw`; for an error that is not an API problem, `Er ging iets mis` and `Probeer het later opnieuw.` (LVG's copy, not in the spec: for the owner's B1 review). Accepted builder's calls: `Vorige stap` on step 1 goes to `/`; a scenario change keeps the session (the sandbox is per session and scenario). The switch shows scenario `bram` as `Loonheffingskorting bij meer instanties`, not the person's name (owner, 10 December 2026; spec corrected); the value stays `bram`.

**Owner, 10 December 2026:** the test band is one row: left the band text and the scenario switch, right Opnieuw beginnen and then the build line; it wraps on narrow screens.

### Task 23: CSP, preview server, Playwright

**Files:**

- Port from LVG: `playwright.config.ts`, `e2e/tsconfig.json`, `e2e/support.ts` (axe and CSP-violation check), `e2e/shell.spec.ts` (from `frame.spec.ts`)
- Modify: `package.json` (`test:e2e`: `vite build && playwright test`; the build sets `VITE_SCENARIOS=aan`)

- [x] **Step 1: Write failing walkthrough** `shell.spec.ts`: `/` loads with no CSP violation and no axe violations; the scenario switch is present; `Opnieuw beginnen` returns to `/`; a build without `VITE_SCENARIOS` has no switch (a second project in the config).
- [x] **Step 2–4:** `npm run test:e2e` (FAIL), implement, (PASS).
- [x] **Step 5:** After owner go-ahead, commit `test: add Playwright with axe and the CSP check`.

**Deviation agreed 10 December 2026 (Task 23, two builds):** `test:e2e` makes two builds instead of one: `vite build --mode scenarios --outDir dist-scenarios` (served on 4173) and a plain build into `dist-zonder-scenarios/` (served on 4174), each previewed in its own mode, so Vite 8 allows both previews at once. `dist/` stays what `npm run build` makes, so running the walkthroughs never changes what is deployed. `@playwright/test` is 1.65.1 (the newest past the 14-day cooldown). An ESLint rule bans the React `style` prop, the one inline style the CSP check cannot see.

### Task 24: Ship Part 5

- [x] **Step 1:** Run the commands including `npm run test:e2e`; show the output. Owner checks the shell visually.
- [x] **Step 2:** After owner go-ahead, push `feat/shell` and open the pull request; the owner merges.

**Decision 10 December 2026 (owner, loading state; from the Part 5 final review):** pages follow the spec's "Shared states" as written. Loaders return un-awaited promises (React Router data mode); a page renders its `StapIndicator` and `PageTitle` (H1, focus) at once and wraps each card in `<Suspense fallback={<LoadState tekst="Gegevens laden…" />}>` with `<Await>`, whose `errorElement` shows the card's `ErrorState`. The first load keeps the shell. `renderPagina` can render a page with pending data, so each screen task tests its loading state. The pattern is built in the Part 5 fix wave, before Task 25, as `src/pages/KaartMetGegevens.tsx` (in `src/pages/` because it reads `ApiError` from `src/api/`, which components may not import). Focus goes to the H1 after navigation, not on the first document load, so the skip link is the first Tab stop (Task 34 tests it that way). Open from the Part 5 final review, to settle in the named task: where the step indicator sits relative to the focused H1, and the copy for a missing value in `DataList` (Task 25, owner); one map of status label texts (before Task 26); per-column alignment in `Tabel` (Task 30); the error texts in `src/api/teksten.ts` join the owner's B1 review. Left for later, recorded here: the scenario list ships in the stable bundle (hidden; cosmetic); the pull-request previews run the API with `PA_SCENARIOS=on` (Parts 7–8 walkthroughs rely on it); the JavaScript chunk is over Vite's 500 kB warning, as LVG's (code splitting when a screen needs it). The first-load fallback has no H1: a page sets its own H1 when it renders, and a generic one would be copy the spec lacks (accepted). Each card's `Suspense` is keyed by its promise, so a revalidation shows `Gegevens laden…` again; after `Probeer opnieuw` focus goes to the card's heading while it loads, then to the start of the restored content (a programmatically focusable wrapper), so a card without a heading of its own is not skipped (ruling, Task 25 review). `test:e2e`'s previews run with `--bypass-lock` (`--strictPort` guards the port), because Playwright's teardown on Windows can leave a stale Vite lock.

---

## Part 6: The eight screens

Branch: `feat/screens` from `acc`. Every page: a loader that calls `src/api/operaties.ts`; the spec's copy exactly; a page test from the contract examples for each state the spec names (filled, each status, error, loading) with axe; `npm run test:e2e` before asking to commit.

### Task 25: Screens 1a and 1b

**Files:** `src/pages/StartPage.tsx`, `src/pages/SituatiePage.tsx`, `src/features/situatie/*`, tests.

- [x] **Step 1: Write failing tests:** 1a has the H1, the three cards with their lists, `Start mijn overzicht` linking to `/situatie`, the small print; 1b shows `12 mei 1958`, `Ja, sinds 12 mei 2025`, each source line, the F01 and F02 texts from the example; out of scope shows the warning and the action instead of `Naar uw inkomsten`; Operaton fallback text shows.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the start and personal situation pages`.

**Decisions 11 December 2026 (owner, Task 25):** (1) On every step page the step indicator stays above the H1, as in the wireframes, and the H1 gets `aria-describedby` pointing at the step text (`Stap [n] van 8: [naam]`), so a screen reader announces the step on arrival; `‹ Vorige stap` stays just before the H1. Built once in `StapIndicator` and `PageTitle`. (2) `DataList` renders every row the page gives it and drops none. A value the source did not deliver keeps its row and reads `Niet bekend` (static page copy, for the owner's B1 review), without a `Bron: … · peildatum …` line. Ruling (Task 25 review): `Ja`/`Nee` are page copy, not `format.ts`; the out-of-scope page test keeps a hand-built fixture, because no baseline scenario is out of scope (spec 1b: covered by API and DMN tests), so the contract gets no `buiten-scope` example.

### Task 26: Screens 2 and 2b

**Files:** `src/pages/InkomstenPage.tsx`, `src/pages/InkomstenToevoegenPage.tsx`, `src/features/inkomsten/*`, tests.

- [x] **Step 1: Write failing tests:** three cards with amounts, labels and `Al ontvangen tot en met 31 augustus 2026: € 8.300`; the AANVULLEN card; total `€ 50.000`; `Inkomsten bevestigen` posts and goes to `/loonheffingskorting`; after confirmation the text and `Verder`; `ONVOLLEDIG` card names the missing item. 2b: the form's labels; amount fields are `inputmode="decimal"` text fields whose value is sent to the API exactly as typed (the API parses it, Task 11); a 400 shows each `fouten` message at its field and in a summary linked to the fields; success returns to `/inkomsten` with `De lijfrente is toegevoegd.`.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the income pages`.

**Decision 11 December 2026 (owner, Task 26):** screen 2's subtitle is `Belastingjaar 2026 · bedragen zijn voorbeelden`, without the example person's name (spec corrected), as the scenario switch no longer shows it. Visual check (owner, 11 December 2026): approved, with one change: every `ContentCard` gets a 1px border on `--lux-color-border-default` (5.7:1 against white, WCAG 1.4.11), with a stronger shadow (`0 2px 6px rgb(0 0 0 / 20%)`) so the card still lifts; `ContentCard.contrast.test.ts` checks it, because axe checks only text contrast.

### Task 27: Screens 3 and 3b

**Files:** `src/pages/LoonheffingskortingPage.tsx`, `src/pages/LhkOpgevenPage.tsx`, `src/features/loonheffingskorting/*`, tests.

- [x] **Step 1: Write failing tests:** rows with label and origin; the ONBEKEND row's sentence and `Opgeven` link; the warning with the API's text; 3b preselects the current status, `Opslaan` PUTs and returns; an unknown `bronId` shows the 404 state.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the loonheffingskorting pages`.

**Deviation agreed 11 December 2026 (Task 27, contract 1.2.0):** screen 3b's H1 names the payer, and `GET /loonheffingskorting` waits on Operaton for F11, so 3b could not show its H1 at once (the loading-state decision). The contract gains `GET /loonheffingskorting/{bronId}`: one source's row (`LhkRij`), no engine call, `404` `Niet gevonden` for an unknown `bronId`; minor version 1.2.0 (`api/README.md` policy, `CHANGELOG.md`). 3b loads only that; the list and its F11 signal stay on screen 3. Rulings from the Task 27 review: `Wijzigen`/`Opgeven` follow the API's status (presentation); the fallback `Volgens [uitvoerder]` without a peildatum stays (the contract allows it) and joins the B1 list; 3b drops the field-level error mapping, because the contract's PUT `400` carries no `fouten` and the radios are always preselected.

**Decision 11 December 2026 (owner, next-step link):** the step indicator shows `Volgende stap ›` right-aligned, opposite `‹ Vorige stap`, only where the page's forward button is plain navigation, to the same address; not where moving on needs an action or a choice (no disabled variant). Tasks 28–32 follow this rule. `Volgende stap ›` joins the owner's B1 list.

### Task 28: Screen 4

**Files:** `src/pages/InkomenPage.tsx`, `src/features/inkomen/*`, tests.

- [x] **Step 1: Write failing tests:** `€ 55.000`; two meters (`value` 38000 and 17000, `max` 55000) with their amounts in text; the table with caption `Inkomen per bron` and a total row; the verzamelinkomen sentence and its info button; NIET_BEREKENBAAR: no total, no verzamelinkomen, the warning.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the expected income page`.

**Decision 11 December 2026 (owner, Task 28):** under INDICATIEF, `Waarom is dit een schatting?` with the API's reasons shows on screen 5 only; the spec's status table is corrected to match its screen 4 and 5 descriptions. B1 list: `Wat is het verzamelinkomen?`, `Totaal`, `Niet bekend` (screen 4). `Tabel` becomes a named, focusable region only when it scrolls sideways (WCAG 2.1.1).

### Task 29: Screen 5

**Files:** `src/pages/PrognosePage.tsx`, `src/features/prognose/*`, tests.

- [x] **Step 1: Write failing tests:** INDICATIEF: `Geschat te betalen bij de jaarafrekening`, `€ 10.635,49`, the label and its text, both reasons, the breakdown table (caption, six rows as the spec); TERUGKRIJGEN and NIHIL headings; NIET_BEREKENBAAR: `We kunnen uw belasting nu niet berekenen`, the missing item, the action, and no `€` in the page's main; the 503 state shows the API's title and `burgerActie`.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the forecast page`.

**Decisions 11 December 2026 (owner, Task 29):** (1) the breakdown table's column headers `Onderdeel` and `Bedrag` are for screen readers only (a `Tabel` option), so it looks as in the wireframe. (2) Under NIET_BEREKENBAAR the page shows every action the API sends, each with its title; the spec's `the API's action` becomes `the API's actions`. Accepted from the review: the F11 text with its ONBEKEND addition on screen 5, the headline amount in cents, `Volgende stap ›` to `/uitleg` (or `/volgende-stap` under NIET_BEREKENBAAR), `signDisplay: 'never'` in `format.ts` (a negative zero reads `€ 0,00`). B1 list: `Onderdeel`, `Bedrag`.

### Task 30: Screens 6 and 6b

**Files:** `src/pages/UitlegPage.tsx`, `src/pages/GegevensEnRegelsPage.tsx`, `src/features/uitleg/*`, tests.

- [x] **Step 1: Write failing tests:** four numbered steps with the API's texts; 6b: the data list (kenmerk, year, status, rule version, parameters `2026.1 — nog niet bevestigd door de Belastingdienst`), three tables with captions, parameter sources as links; NIET_BEREKENBAAR: steps without amounts.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the explanation pages`.

**Decisions 11 December 2026 (owner, Task 30):** (1) screen 6 gets a second button, `Vergelijk wat u kunt doen` → `/scenarios` (under NIET_BEREKENBAAR `Naar uw volgende stap` → `/volgende-stap`, as screen 5), so step 7 is reachable from 6; by the next-step rule screen 6 shows `Volgende stap ›` to the same address. 6b keeps its step indicator (step 6, `‹ Vorige stap` → `/uitleg`, no `Volgende stap`), its only way back. (2) 6b's `Gebruikte gegevens` table becomes readable through contract 1.3.0, as Task 30a below. Accepted from the review: per-column alignment in `Tabel`, body cells top-aligned, row headers wrapping in text-only tables. B1 list: `[omschrijving] ([bron])`, `[id] — bevestigd door de Belastingdienst`, `Ja`/`Nee` in the inputs table.

### Task 30a: A readable trace (contract 1.3.0)

**Files:** `api/openapi.yaml`, `api/README.md`, `CHANGELOG.md`, `api/src/` (the trace mapping), `api/src/mock/teksten.js`, `src/api/schemas.ts`, `src/features/uitleg/*`, tests.

Additive minor version 1.3.0: each `spoor.invoer[]` gains `eenheid` (`EURO`, `DATUM`, `JAAR`, `JA_NEE`, `CODE`, `TEKST`) and, for coded values, an optional `waardeTekst` from `teksten.js`; `waarde` stays exact, so replay is unaffected. 6b formats each value by its unit (`€ 13.850`, a date, `Ja`/`Nee`) or shows `waardeTekst`; no date-shape guessing in `src/`. `Bron` stays empty for what the citizen gave (`Soort` says it).

- [x] **Step 1: Write failing tests:** contract examples carry `eenheid` for every input; API responses validate; 6b shows `€ 13.850` for an amount, a readable text for `PENSIOEN` and `JA`, no raw code.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: make the trace readable`.

**Decisions 11 December 2026 (owner, Task 30a):** (1) Deviation: `eenheid` gains a seventh value, `LAND`, for the country code (D03), formatted as screen 1b does (`Nederland`). (2) An empty `einddatum` (D08) means an open-ended relation, as the sources and the decision read it, so the API sends `waardeTekst` `Geen einddatum` (still contract 1.3.0; the field description widened), not `Niet bekend`. Accepted from the review: the regenerated traces (only `berekeningId`, `berekendOp`, `regelversie.versie` and `definitieId` moved). B1 list: `Ja`/`Nee`/`Onbekend` for the LHK status, `Niet gekozen`, `Geen einddatum`.

### Task 31: Screen 7

**Files:** `src/pages/ScenariosPage.tsx`, `src/features/scenarios/*`, tests.

- [x] **Step 1: Write failing tests:** three cards with labels `REFERENTIE`, `SIMULATIE`; B's form is `method="get"` with one radio per `keuzeInstanties`, the `standaard` one checked, submitting navigates to `/scenarios?instantie=…` and the loader passes it; B's texts with `€ 519,88` and `€ 8.555,97`; C's text with `4` and `€ 2.658,87`; the fixed warning with the annual tax; NIET_BEREKENBAAR: no `€`; `nietMeegerekend` shows its reason.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the scenarios page`.

**Rulings 11 December 2026 (Task 31):** C's `Te betalen bij de jaarafrekening: ongeveer € 0,00.` follows the owner's `€ 0,00` ruling of Task 21 (spec 7 corrected). Under NIET_BEREKENBAAR screen 7 shows no form and no fixed warning (nothing to recalculate; the warning names a calculated amount). Only B reloads on `Bereken opnieuw`: A, C and the annual tax do not depend on `instantie` (API `scenariosVan`, DMN). `(september tot en met december)` is spec copy that holds for the peildatum of 31 August, as the API's `Vanaf september`; a later contract version can send the period. C's nothing-due text shows only when the API leaves out all of C's amounts. B1 list: `Terug te krijgen bij de jaarafrekening`.

**Decision 11 December 2026 (owner, one route):** every status follows the same route, 5 → 6 → 7 → 8; `‹ Vorige stap` and `Volgende stap ›` always lead to the neighbouring step. Under NIET_BEREKENBAAR screen 5 keeps `Bekijk berekening` → `/uitleg` and `Vergelijk wat u kunt doen` → `/scenarios`, and screen 6 keeps `Vergelijk wat u kunt doen` → `/scenarios` (screens 6 and 7 explain without amounts); screen 5 still shows `Wat kunt u doen?` with the API's actions. This supersedes the NIET_BEREKENBAAR `Naar uw volgende stap` on screens 5 and 6 (Tasks 29 and 30); the pages no longer choose a route by status. Found in the owner's visual check of Task 31: forward skipped 6 and 7, back did not.

### Task 32: Screen 8

**Files:** `src/pages/VolgendeStapPage.tsx`, `src/features/volgendeStap/*`, tests.

- [x] **Step 1: Write failing tests:** one card per action in the API's order, external links marked as external; `Terug naar het begin` links to `/`; the closing sentence; `lh-ontbreekt` example shows `Vraag de ontbrekende gegevens op`.
- [x] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [x] **Step 5:** After owner go-ahead, commit `feat: add the next step page`.

**Deviation agreed 11 December 2026 (Task 32, contract 1.4.0):** spec 8 puts the button `Terug naar het begin` → `/` in the `Bereken later opnieuw` card, but the contract's action has no link, and choosing it by `type` in the page would be business logic. The action `bereken-later-opnieuw` gains `linkTekst` `Terug naar het begin` and `href` `/` from `teksten.js`; additive minor version 1.4.0 (`api/README.md` policy, `CHANGELOG.md`). `ActieKaart` routes an `href` starting with `/` through the router. Task 30's M4 (marking external links) is done here, for screen 8 and 6b's parameter sources alike.

**Rulings 11 December 2026 (Task 32 review):** `Terug naar het begin` is the action's link, rendered as the other action links, not a button (spec 8 corrected). Screen 5 under NIET_BEREKENBAAR shows it too in its `Bereken later opnieuw` card: the same API action, and hiding it would take a `type` choice in `src/`. The closing sentence is page copy outside the cards and shows while loading and with the 503 card. External links stay in the same tab, with an icon and a visually hidden ` (externe website)`. B1 list: `(externe website)`.

### Task 33: Ship Part 6

- [x] **Step 1:** Run the commands; show the output. Owner checks every screen at 1440 px and 375 px.
- [x] **Step 2:** After owner go-ahead, push `feat/screens` and open the pull request; the owner merges.

---

## Part 7: Walkthroughs and accessibility

Branch: `feat/e2e` from `acc`. The API in `vite preview` calls the Operaton in `OPERATON_BASE_URL` (local by default).

### Task 34: Walkthroughs

**Files:** `e2e/bram.spec.ts`, `e2e/scenarios.spec.ts`, `e2e/sandbox.spec.ts`, `e2e/toetsenbord.spec.ts`, `e2e/fixtures/*`.

- [x] **Step 1: Write failing walkthroughs:** `bram.spec.ts`: from `/` through every screen, adding the lijfrente with the spec's walkthrough values, confirming, answering nothing on screen 3, seeing `€ 10.635,49` and INDICATIEF on 5, choosing Metabo in B and seeing B change, ending on 8; axe and the CSP check on every page. `scenarios.spec.ts`: `lhk-een` (no signal, `€ 3.852,54`), `lhk-onbekend` (ONBEKEND row, INDICATIEF), `lh-ontbreekt` (NIET BEREKENBAAR, no `€` on screens 4–8). `sandbox.spec.ts`: the added lijfrente is gone after `Opnieuw beginnen`; a second browser context does not see the first one's lijfrente. `toetsenbord.spec.ts`: Bram's path by keyboard only; focus on each H1.
- [x] **Step 2–4:** `npm run test:e2e` (FAIL where pages lack hooks), fix, (PASS). A failure in the parallel run is re-run alone before any conclusion.
- [x] **Step 5:** After owner go-ahead, commit `test: add the walkthroughs`.

**Decision 11 December 2026 (owner, Part 6 final review):** `Wat ontbreekt er?` becomes a heading (h2, as its sibling `Wat kunt u doen?`) on screens 4, 5 and 7, so heading navigation reaches the missing items; done in this task.

**Deviations and rulings 11 December 2026 (Task 34):** (1) `src/api/schemas.ts` sets `z.config({ jitless: true })` before the first schema: zod otherwise probes `new Function`, a CSP violation (`script-src` without `unsafe-eval`) on every page, found by the walkthroughs' CSP check; the CSP is not loosened. (2) Under NIET_BEREKENBAAR no calculated amount shows on screens 4–8; screen 4's `Inkomen per bron` table still shows what the sources delivered (spec 4), so the walkthrough allows `€` only there. (3) Files: the status scenarios are in `e2e/testscenarios.spec.ts` (`e2e/scenarios.spec.ts` is screen 7); `e2e/route.spec.ts` is folded into it; `e2e/csp.spec.ts` proves the preview serves the CSP header and that the check catches a violation. (4) The walkthroughs that need the engine skip with a stated reason when Operaton does not answer, and fail when Operaton answers but the API still reports the calculation unavailable (deploy the DMN), until Part 8 puts an engine in CI.

**Decision 11 December 2026 (owner, Task 34):** the `Wat ontbreekt er?` heading keeps the warning box's bold body size; it stays part of the box it heads, and screen readers still find it as a heading. On screen 5 it sits inside the card `We kunnen uw belasting nu niet berekenen`, also an h2; it stays h2 there too, as decided, so heading navigation at level 2 reaches it on every screen (Task 34 review M4).

### Task 35: Ship Part 7

- [x] **Step 1:** Run the commands; show the output.
- [x] **Step 2:** After owner go-ahead, push `feat/e2e` and open the pull request; the owner merges.

---

## Part 8: DMN and walkthroughs in CI, domains, release

Branch: `feat/ci` from `acc`.

### Task 36: DMN and walkthrough jobs in CI

The supply-chain workflows moved to Task 3a and the deploy workflows and Azure to Part 1b (owner, 10 December 2026).

**Files:**

- Modify: `.github/workflows/azure-pa-acc.yml`, `.github/workflows/azure-pa-stable.yml`, `api/package.json` (`deploy:dmn:test`), `SECURITY-PIPELINE.md`

**Note (10 December 2026, Task 23):** `npm run test:e2e` builds into `dist-scenarios/` and `dist-zonder-scenarios/`; the workflows deploy `dist/` from `npm run build`, never from `dist-scenarios/`.

- [x] **Step 1:** Add to both deploy workflows a service container `operaton/operaton`, pinned by digest at Operaton 2.1.5, the local engine's version and that of the planned `acc.operaton.open-regels.nl` (owner, Task 19 Step 2), on `localhost:8080`. Then `OPERATON_BASE_URL=http://localhost:8080/engine-rest npm run test:dmn`, and `npm run deploy:dmn:test --prefix api` (deploys `dmn/*.dmn` to that container through `engine.js`) before the walkthroughs (`npm run test:e2e`), whose `vite preview` API uses the same `OPERATON_BASE_URL`. This container is a throwaway test engine; the LDE is not reachable from CI (open question 10).
- [x] **Step 2:** Run `npx zizmor .github/workflows` if available, and `npm run check-supply-chain`. Expected: no findings.
- [x] **Step 3:** After owner go-ahead, commit `ci: run the DMN tests and walkthroughs in CI`.

**Decisions and rulings 11 December 2026 (Task 36):** (1) Owner: CI's deploy of `dmn/` to the job's own throwaway Operaton container needs no LDE validation (the LDE is not reachable from CI); every deployment to a real engine still does (CLAUDE.md). (2) `deploy:dmn:test` deploys under the production decision keys: the walkthroughs' API calls `pa_prognose_2026`, and the Part 4 I2 ruling (test deployments under their own key) protects a shared engine; the script refuses without `PA_THROWAWAY_ENGINE=1`, without an explicit localhost `OPERATON_BASE_URL`, and on an engine that already has a `pa-dmn` deployment. (3) The image `operaton/operaton:2.1.5` is pinned by digest and kept by hand (a Renovate rule holds it), following the local and planned acc engine. (4) `PA_E2E_ENGINE_REQUIRED=1` in CI turns the walkthroughs' engine skip into a failure. (5) `test:dmn` and the walkthroughs run on the `.nvmrc` Node; `test:api` on Node 22 covers the runtime that ships. (6) The stable workflow runs the full walkthroughs too. (7) The Playwright report is uploaded on failure, kept 7 days (mock data only).

### Task 37: Azure Static Web Apps

Moved to Task 4a (owner, 10 December 2026).

### Task 38: Ship Part 8

- [x] **Step 1:** Run the commands; show the output. Push `feat/ci` after the owner's go-ahead and open the pull request; its preview deploys. Owner checks the preview; owner merges; `acc` deploys.
- [x] **Step 2:** Check `https://<pa-acc default host>/api/v1/prognoses/2026` answers for `bram` (INDICATIEF, `8740.29`).

**Correction 11 December 2026 (Task 38 Step 2):** the plain `bram` scenario has € 50.000 without the lijfrente and answers `8740.29` (as `api/test/dmn/scenarios.test.js` and `e2e/prognose.spec.ts` pin); `10635.49` is Bram's total after he adds the lijfrente in a session (spec, walkthrough values). The acc site answered 200, `api-version: 1.4.0`, INDICATIEF, `8740.29`.

### Task 39: Domains and required checks

- [x] **Step 1:** Propose the DNS records to the owner: `CNAME acc.pa → <pa-acc default host>` and `CNAME pa → <pa-stable default host>` in zone `open-regels.nl` (subscription "Platform Regelbeheer 2025 - C1427", resource group `RG_PlatformRegelbeheer2025`); after the owner's yes, create them with `az network dns record-set cname set-record` and bind with `az staticwebapp hostname set`. If the write is refused, write `scripts/dns-pa.sh` (idempotent, `--dry-run`) for the owner.
- [x] **Step 2:** Confirm `https://acc.pa.open-regels.nl/` serves the start page with a valid certificate.
- [x] **Step 3:** Check that the rulesets require what LVG's do (set in Tasks 4 and 4c): `acc supply-chain gate` requires `audit`, `scan`, `Build and deploy ACC`, `lockfile-review`; `main promotion gate` requires `audit`, `scan`. Add any that is missing and has reported at least once.
- [x] **Step 4:** Open the follow-up issue `Feedback-knop op acc (zoals LVG)` (O7) after the owner's go-ahead, without attribution.

**Done 11 December 2026 (Task 39):** the owner approved the records; `acc.pa` and `pa` are CNAMEs (TTL 3600) to the two default hosts, bound to `pa-acc` and `pa-stable` with Azure-managed certificates (valid to 11 June 2027); both sites answer 200. The rulesets already required every listed check: no change. The feedback issue is GitHub #20; the owner chose GitHub issues as its target.

### Task 39a: Social cards

Added 11 December 2026 (owner): link-preview cards per site from the handoff `docs/pa-social-cards-handoff/` (local only, never committed), after LVG's Task 23a. Branch `feat/social-cards` from `acc`, its own pull request, merged before Task 40 so release 2026.12.0 ships it.

**Files:**

- Create: `public/og-image-stable.png`, `public/og-image-acc.png`, `docs/social/Social cards PA.html`, `docs/social/render-cards.mjs`, `vite/socialMetaPlugin.js`, `vite/socialMetaPlugin.test.js`, `e2e/social.spec.ts`
- Modify: `src/lib/siteInfo.ts`, `src/lib/siteInfo.test.ts`, `vite.config.js`, `docs/runbook.md`, `README.md`, `CLAUDE.md`

- [x] **Step 1: Cards.** Copy both PNGs to `public/` and the card source and render script to `docs/social/`; run `node docs/social/render-cards.mjs` once: both PNGs 1200 × 630, no visible difference from the handoff's.
- [x] **Step 2: Site URL fallback.** Export `FALLBACK_SITE_URL = 'https://pa.open-regels.nl'` from `src/lib/siteInfo.ts`, test first; the title rules stay.
- [x] **Step 3: Meta tags.** Add `vite/socialMetaPlugin.js` and its test (test first, seen failing); wire `socialMetaPlugin(siteUrl)` after `pageTitle`. Vitest excludes `docs/**`, so a handoff copy of a test is never run.
- [x] **Step 4: Walkthrough.** Add `e2e/social.spec.ts`; it accepts either card, because the walkthroughs build without `VITE_SITE_URL`.
- [x] **Step 5: Docs.** The link-preview check in the runbook's review checklist; the card source in `README.md`; `docs/social/` and the social meta tags in CLAUDE.md's repository map.
- [x] **Step 6: Check.** Every command; two builds (`VITE_SITE_URL=https://acc.pa.open-regels.nl npm run build` and `npm run build`) show the acc and the stable card and title; no `style` attribute or inline script in `dist/index.html`.
- [x] **Step 7:** After the owner's go-ahead, commit `feat: add social cards and link-preview meta tags per site`, push `feat/social-cards` and open the pull request into `acc`; the owner merges.
- [x] **Step 8:** Owner checks `https://acc.pa.open-regels.nl/` in the LinkedIn Post Inspector (`og-image-acc.png`); tick in the next docs commit.

### Task 40: Release 2026.12.0 and the stable release

**Scope 11 December 2026 (owner):** the README rewrite (`docs: describe PA in the README`) is part of the release, on its branch. `npm run sbom` and `npm run sbom:check` now cover both projects, and `npm run sbom` formats what it writes with Prettier (the check compares the parsed document), as `sbom.yml` and `SECURITY-PIPELINE.md` already said; that file's Node pin is corrected to 24.22.3. The version was already `2026.12.0` from Task 1.

- [x] **Step 1:** As LVG's runbook "Release": branch `chore/release-2026.12.0`, SBOMs (`npm run sbom`, `npm run sbom:check`), pull request into `acc`; owner merges.
- [ ] **Step 2:** Owner promotes `acc` to `main` by pull request; check `https://pa.open-regels.nl/` has no scenario switch and its API ignores `X-PA-Scenario`. Owner checks `https://pa.open-regels.nl/` in the LinkedIn Post Inspector (`og-image-stable.png`, Task 39a).
- [ ] **Step 3:** Add the iteration log entry to `docs/runbook.md`; after owner go-ahead, commit `docs: log the baseline release`.
