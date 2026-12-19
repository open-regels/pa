# PA: Persoonlijke Assistent

A sandbox of the Persoonlijke Assistent MVP: a citizen dashboard that gives AOW pensioners
with several income sources an indicative forecast of their 2026 income tax, premiums and Zvw
contribution, detects the loonheffingskorting applied at more than one payer, and shows what
they can do about it.

PA is a **sandbox**: data and login are mocked, persons and sources have opaque ids, and no
choice is ever sent to a payer or the Belastingdienst; the scenarios are simulations only.
`main` is the stable release, not a production system. The rules F01 to F12 and the 2026
parameters run as DMN on Operaton; the front end and the API decide nothing themselves.

## Sites

| Site                          | Source | Deployed by           |
| ----------------------------- | ------ | --------------------- |
| https://acc.pa.open-regels.nl | `acc`  | `azure-pa-acc.yml`    |
| https://pa.open-regels.nl     | `main` | `azure-pa-stable.yml` |

Every pull request into `acc` gets its own preview environment.

The test band at the top shows which release and build you are viewing
(`v<version> · build <sha> · #<run>`; a local build shows `lokale build`) and has
`Opnieuw beginnen`. On the acceptance site and in previews it also has the scenario switch; the
stable release has none, and its API ignores a chosen scenario. The acceptance site's tab title
starts with `ACC - `.

Each site has its own link-preview card (the acceptance card is marked). The cards
(`public/og-image-stable.png`, `public/og-image-acc.png`) are rendered from
`docs/social/Social cards PA.html` with `node docs/social/render-cards.mjs`; commit the source
and the PNGs together.

## The journey

| Screen | Route                                   | What the citizen does                                |
| ------ | --------------------------------------- | ---------------------------------------------------- |
| 1      | `/`, `/situatie`                        | Starts, and checks the situation the forecast is for |
| 2      | `/inkomsten`, `/inkomsten/toevoegen`    | Checks the income per source, adds a missing one     |
| 3      | `/loonheffingskorting`                  | Says where the loonheffingskorting is applied        |
| 4      | `/inkomen`                              | Sees the expected income for 2026                    |
| 5      | `/prognose`                             | Sees the forecast, its status and its breakdown      |
| 6      | `/uitleg`, `/uitleg/gegevens-en-regels` | Reads why, and which amounts and rules were used     |
| 7      | `/scenarios`                            | Compares what they can do (a simulation only)        |
| 8      | `/volgende-stap`                        | Sees the next step                                   |

Every forecast has a status from the DMN (F12): `BEREKEND`, `INDICATIEF` or
`NIET_BEREKENBAAR`. A missing value lowers the status; it is never read as zero or as "nee".

## How it works

```mermaid
flowchart LR
  subgraph browser["Browser"]
    shell["Shell and test band<br/>src/shell"]
    routes["Routes and loaders<br/>src/routes.tsx"]
    pages["Pages, features,<br/>UI components"]
    client["API client + zod<br/>src/api"]
    shell --> routes --> pages
    routes -- "loaders" --> client
  end

  subgraph host["Same origin: /api/v1"]
    dev["Vite plugin<br/>dev and preview"]
    swa["Azure Functions<br/>Static Web Apps"]
  end

  subgraph api["PA API (api/, Node 22)"]
    router["Router, problem+json"]
    resources["Resources<br/>gather inputs, map outputs"]
    mock["Mock sources, scenarios,<br/>sandbox, texts"]
    operatonclient["Operaton client"]
    router --> resources
    resources --> mock
    resources --> operatonclient
  end

  operaton[("Operaton<br/>pa_prognose_2026")]

  client -- "fetch" --> dev
  client --> swa
  dev --> router
  swa --> router
  operatonclient -- "DMN evaluate" --> operaton
  contract[["api/openapi.yaml<br/>contract with examples"]]
  contract -. "validates" .-> resources
  contract -. "mirrored by" .-> client
```

- **The DMN decides.** `dmn/pa_prognose_2026.dmn` holds the rules F01 to F12 and the 2026
  parameters, and decides the status (F12), the multiple-LHK signal (F11) and the allowed
  actions. It rounds each reported component to cents, half up. The API gathers the inputs,
  calls Operaton and maps the outputs, with no fallback rule of its own. See `dmn/README.md`.
- **No business logic in the front end.** Pages present the amounts, statuses, texts and
  actions (`acties`) the API delivers; `src/lib/format.ts` only formats with `Intl` in `nl-NL`.
- **Contract first.** `api/openapi.yaml` (OpenAPI, linted against the Dutch API Design Rules)
  is written before the code, with an example for every response. The API tests validate the
  handlers against it, and `src/api/schemas.ts` mirrors it in zod. Errors are
  `application/problem+json` with a `burgerActie`. Version history: `api/CHANGELOG.md`.
- **Layers.** Only `src/api/` fetches, and it validates every response. Pages get their data
  from route loaders; features and components take data and text as props.
- **Strict CSP.** Both sites send a content security policy without `unsafe-inline` or
  `unsafe-eval`. LUX's run-time styles move into a stylesheet at build time
  (`vite/luxCssPlugin.js`), and `vite preview` sends the deployed headers
  (`vite/swaHeadersPlugin.js`), so a violation shows up locally and in the walkthroughs first.
- **Operaton only from `api/`.** No Operaton address or login reaches the browser
  (`npm run check-bundle`).

## Stack

| Part          | Choice                                                                          |
| ------------- | ------------------------------------------------------------------------------- |
| Front end     | React 18, React Router 7 (data mode), strict TypeScript, Vite 8                 |
| Design        | LUX (`@lux-design-system/components-react`, tokens), SCSS modules on `--lux-*`  |
| Validation    | zod schemas mirroring the contract                                              |
| API           | Node 22, Azure Functions v4 as Static Web Apps managed functions, JavaScript    |
| Decision      | Operaton 2.1.5, DMN `pa_prognose_2026` (source in `dmn/`)                       |
| Tests         | Vitest with Testing Library, jsdom and axe; Playwright with axe and a CSP check |
| Code checks   | ESLint (type-checked, zero warnings), Prettier, Spectral (API Design Rules)     |
| Accessibility | WCAG 2.2 AA                                                                     |

## Repository

| Path                | Contents                                                                |
| ------------------- | ----------------------------------------------------------------------- |
| `src/api/`          | API client, zod schemas                                                 |
| `src/pages/`        | One page per route, with its loader                                     |
| `src/features/`     | Page sections                                                           |
| `src/components/`   | UI components on LUX                                                    |
| `src/shell/`        | Header, test band, skip link, footer                                    |
| `e2e/`              | Playwright walkthroughs                                                 |
| `api/`              | PA API: contract, resources, mock sources, sandbox, Operaton client     |
| `dmn/`              | The PA decisions for 2026 and their README                              |
| `vite/`             | Vite plugins: the API in dev and preview, LUX CSS, headers, social tags |
| `scripts/`          | Bundle check, dependency gates, SBOM, DMN validate and deploy scripts   |
| `docs/superpowers/` | The baseline's spec and plan                                            |
| `docs/designs/`     | The wireframes of the functional design v0.2                            |
| `docs/social/`      | The link-preview cards' source and render script                        |
| `docs/runbook.md`   | The iteration loop, local setup, scenarios and review                   |

## Prerequisites

- Node.js in the version named in `.nvmrc`, with npm 11.10 or newer.
- A local Operaton 2.1.5 on `http://localhost:8081` with `pa_prognose_2026` deployed. Without
  it the forecast shows as unavailable.
- The Linked Data Explorer backend on `http://localhost:3001`, to validate the DMN before it is
  deployed.

## Getting started

```bash
npm ci
npm ci --prefix api
npx playwright install chromium   # once, for the walkthroughs
bash scripts/deploy-dmn-local.sh  # validates with the Linked Data Explorer first
npm run dev
```

`npm run dev` first checks that both installs match their lockfiles. If they do not, it stops
and asks for `npm ci`. The app runs on http://localhost:5173, and the PA API on
http://localhost:5173/api/v1/. Changes in `api/` need a dev server restart.

### Settings

The API's settings stay on the server and never reach the browser. Override the defaults in
`.env.local`, which is never committed:

| Variable            | Default                             | Purpose                                |
| ------------------- | ----------------------------------- | -------------------------------------- |
| `OPERATON_BASE_URL` | `http://localhost:8081/engine-rest` | The Operaton the API calls             |
| `OPERATON_USER`     | `demo`, local engine only           | Local Operaton login, server side only |
| `OPERATON_PASSWORD` | `demo`, local engine only           | Local Operaton login, server side only |
| `PA_SCENARIOS`      | `on`                                | Lets `X-PA-Scenario` choose a scenario |
| `LDE_BASE_URL`      | `http://localhost:3001/v1`          | The DMN validator                      |
| `VITE_SCENARIOS`    | `aan` locally                       | Shows the scenario switch in the band  |

### Scenarios

The API simulates four citizens: `bram` (the default, with the loonheffingskorting at three
payers), `lhk-een`, `lhk-onbekend` and `lh-ontbreekt`. Choose one with the switch in the test
band. Each browser tab has its own sandbox, and `Opnieuw beginnen` clears it. See
`docs/runbook.md`.

## Scripts

| Script                       | Purpose                                                           |
| ---------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                | Dependency check, then the dev server with the API                |
| `npm run build`              | Production build in `dist/`                                       |
| `npm run preview`            | Serve the build with the API and the deployed headers             |
| `npm test`                   | Front-end tests (Vitest, jsdom, axe)                              |
| `npm run test:api`           | API tests, responses validated against the contract               |
| `npm run test:dmn`           | DMN tests against the local Operaton                              |
| `npm run validate:dmn`       | `dmn/` against the Linked Data Explorer validator                 |
| `npm run test:e2e`           | Two builds, then the Playwright walkthroughs (desktop and mobile) |
| `npm run test:scripts`       | Tests of the dependency and supply-chain scripts                  |
| `npm run lint`               | ESLint, zero warnings                                             |
| `npm run typecheck`          | TypeScript, strict (front end and walkthroughs)                   |
| `npm run lint:contract`      | The contract against the API Design Rules                         |
| `npm run check-format`       | Check formatting (`npm run format` fixes it)                      |
| `npm run check-bundle`       | No Operaton address or local login in `dist/`                     |
| `npm run deps:check`         | Check that both installs match their lockfiles                    |
| `npm run check-previews`     | Find preview environments left behind by closed pull requests     |
| `npm run check-mirror`       | Compare the GitLab mirror with GitHub; it never pushes            |
| `npm run check-supply-chain` | Check pinned actions against `SECURITY-PIPELINE.md`               |
| `npm run audit:signatures`   | Verify npm registry signatures                                    |
| `npm run sbom`               | Write the release SBOMs (`npm run sbom:check` checks them)        |

Git hooks run lint-staged on commit, and on push the dependency check, lint, type-check, both
test suites, the contract lint and the format check.

## How changes reach the sites

1. Branch from `acc` and open a pull request into `acc`. Checks run, a preview is deployed,
   and CI runs the DMN tests and the walkthroughs against its own throwaway Operaton.
2. After merging, `acc.pa.open-regels.nl` is updated.
3. A release pull request sets the version (CalVer, `YYYY.MM.patch`) and the SBOMs; then a
   pull request from `acc` to `main` promotes the work, and the stable release is updated.

`acc` and `main` accept changes only through pull requests, with required checks. Renovate
proposes dependency updates. See [SECURITY-PIPELINE.md](SECURITY-PIPELINE.md) for the checks,
pinning, the content security policy and the rulesets.

## Licence

[EUPL 1.2](LICENSE)
