# CLAUDE.md

Guidance for Claude Code in this repository. Read it in full at the start of every session.

## What this is

PA is a sandbox of the Persoonlijke Assistent MVP: a citizen dashboard that gives AOW
pensioners with several income sources an indicative forecast of their 2026 income tax,
premiums and Zvw contribution, detects the loonheffingskorting applied at more than one payer,
and shows what they can do about it. Data and login are mocked. The rules F01–F12 and the 2026
parameters run as DMN (`dmn/pa_prognose_2026.dmn`) on Operaton. `acc` deploys to
`acc.pa.open-regels.nl`, `main` (the "stable release", never "production") to
`pa.open-regels.nl`. The reference codebase is `open-regels/lvg` (branch `acc`), never changed
from here.

## Current work

The baseline. Three documents govern it; read all three before changing anything:

| Document                                                  | Role                                                |
| --------------------------------------------------------- | --------------------------------------------------- |
| `docs/superpowers/specs/2026-12-09-pa-baseline-design.md` | What to build: screens, Dutch copy, API, DMN, rules |
| `docs/superpowers/plans/2026-12-09-pa-baseline.md`        | How to build it: parts, tasks, steps, commits       |
| `docs/runbook.md`                                         | The iteration loop, local setup, review             |

Work through the plan task by task with the superpowers:subagent-driven-development or
superpowers:executing-plans skill, as the plan's header says. Find the first unchecked step,
confirm with the owner that this is where to resume, and tick steps (`- [x]`) in the plan as
they are done, in the same commit as the work.

The design source is the functional design v0.2 and its chapter 6 wireframes
(`docs/designs/fo-v0.2/`). The spec is leading where it deliberately differs from them (its
"Decisions" and errata E1–E10).

## Working with the owner

- Ask before every `git commit`: stage, report what is staged, stop. One message may approve
  several named commits. The builder pushes the branch and opens the pull request; the owner
  merges every pull request; never push to `acc` or `main`.
- No Claude attribution anywhere: not in commits, pull requests, issues, comments or files.
- Never bypass hooks (`--no-verify`, `HUSKY=0`, `SKIP=`). A failing hook is reported.
- Never start or stop the owner's dev server, the local Operaton or the Linked Data Explorer,
  and never run `npm ci`. Ask the owner. Add dependencies with `npm install`; `.npmrc` enforces
  a 14-day release cooldown; never force a version past it; report new transitive peers.
- Browser automation is allowed: run `npm run test:e2e` (its own preview servers on ports 4173 and 4174)
  before asking to commit a UI change. The owner does the visual design check.
- Ask clarifying questions one at a time, in chat, with your recommended answer.
- If the plan turns out wrong or incomplete, stop and ask. Record an agreed deviation in the
  plan, under its task, in the same commit.
- **Azure:** the builder has the `az` CLI and does the Azure work itself. Before creating or
  changing a resource, say what (names, region, values) and wait for the owner's yes. Steps on
  the owner's side are bash scripts in `scripts/`: idempotent, `set -euo pipefail`, no secrets,
  `--dry-run`, a comment block on what they change.
- **DMN:** the builder deploys to the local Operaton only. The owner deploys to
  `operaton.open-regels.nl` with `scripts/deploy-dmn-public.sh`. Every deployment is preceded
  by validation with the Linked Data Explorer (`npm run validate:dmn`, `localhost:3001`). CI
  validates `dmn/` with the LDE's published image before it deploys to the job's own throwaway
  Operaton container (`deploy:dmn:test`).

## Rules that the code must keep

Breaking one fails the work even when all checks pass.

- **No business logic in `src/`.** No rates, thresholds, credits, rounding rules, date
  comparisons, status derivations or choice of actions. The API delivers amounts, statuses,
  texts and allowed actions (`acties`); pages present them. `src/lib/format.ts` only formats
  with `Intl` in `nl-NL`.
- **The DMN decides, the API does not decide around it.** `api/` gathers inputs, calls
  Operaton and maps outputs; it adds no fallback rule. The status (F12) and the multiple-LHK
  signal (F11) are DMN outputs.
- **The published version counts.** PA calculates with the version of the rules that is published
  as the current one, by its deployment id, never with the newest on Operaton. The publication is
  read in `api/src/regels/` only. Without a usable list there is no forecast (503). A local engine
  uses the recorded list, `api/src/regels/opgenomen.js`.
- **Contract first.** A field goes into `api/openapi.yaml`, with an example, before code uses
  it; `src/api/schemas.ts` follows; `npm run lint:contract` passes; version policy in
  `api/README.md`.
- **Layers.** Only `src/api/` fetches and validates with zod. Pages get data from loaders;
  features and components take data and text as props. Browser storage is never read while
  rendering. `src/pages/`, `src/features/` and `src/components/` never import from
  `src/shell/`.
- **Strict CSP.** No `style` attributes or inline scripts. LUX's runtime styles go through the
  LUX CSS plugin.
- **Errors** are `application/problem+json` with `burgerActie`.
- **Operaton only from `api/`.** No Operaton URL or credentials in `dist/`
  (`npm run check-bundle`).
- **Privacy.** No BSN, address or other personal data in URLs, logs or browser storage. The
  mock has no BSN; persons and sources have opaque ids.
- **Missing is never zero.** A missing value lowers the status; it is never treated as 0 or as
  "nee".
- **Rounding** is the DMN's: each reported component to cents, half up; totals are sums of
  rounded components. The API does not round again.
- **Scenarios are simulation only.** No mutation at any payer or the Belastingdienst.
- **No generative AI** produces amounts or legal outcomes.
- **`api/` runs on Node 22** (SWA managed functions). The front-end toolchain uses `.nvmrc`.

## Language

- Conversation, code, comments, commit messages and documentation: English, Markdown.
- Interface copy: Dutch at B1, exactly as in the spec. API texts live in
  `api/src/mock/teksten.js`.
- API field and schema names: Dutch, as in the spec's examples.
- Front-end code in strict TypeScript; `api/` stays JavaScript.

## Accessibility

WCAG 2.2 AA. One H1 per page, focus to it after navigation, a skip link, visible focus, no
meaning in colour alone (each status has its text), tables with captions, form errors linked to
their fields. Every distinct rendered state runs axe in the component and page tests: each
screen, component and state (filled, loading, error, not calculable) at least once; a test that
only checks behaviour in a state already covered need not repeat it (owner, 11 December 2026).
Every walkthrough runs `@axe-core/playwright`. LUX components where they exist; local
components with SCSS modules on `--lux-*` tokens.

## Commands

| Command                              | Purpose                                                                           |
| ------------------------------------ | --------------------------------------------------------------------------------- |
| `npm run dev`                        | Front end and API on localhost:5173 (the owner runs it)                           |
| `npm test`                           | Front-end tests with axe                                                          |
| `npm run test:api`                   | API tests, responses validated against the contract                               |
| `npm run test:dmn`                   | DMN tests on the local Operaton (CI: a container), compared with edge-rule-engine |
| `npm run validate:dmn`               | `dmn/` against the Linked Data Explorer validator                                 |
| `npm run lint:contract`              | ADR linter on `api/openapi.yaml`                                                  |
| `npm run lint`                       | ESLint, `--max-warnings 0`                                                        |
| `npm run typecheck`                  | TypeScript, strict                                                                |
| `npm run test:e2e`                   | Playwright walkthroughs with axe, own preview servers (4173, 4174)                |
| `npm run check-format`               | Prettier                                                                          |
| `npm run build`                      | Production build                                                                  |
| `npm run check-bundle`               | Forbidden strings in `dist/`                                                      |
| `bash scripts/deploy-dmn-local.sh`   | Validate, then deploy `dmn/` to the local Operaton only                           |
| `bash scripts/evaluate-dmn-local.sh` | Evaluate Bram's scenarios on the local Operaton                                   |

Before reporting a part done, run every command that exists by then and show the result.

## Repository map

| Path                   | Contents                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/`                 | React front end: `api/`, `pages/`, `features/`, `components/`, `shell/`, `lib/`, `styles/`, `test/`           |
| `api/`                 | PA API: contract, core, resources, mock sources, sandbox, Operaton client, published versions (`src/regels/`) |
| `dmn/`                 | The PA decisions for 2026 and their README                                                                    |
| `publications/`        | The PA rules as `.ttl` publications for the TTL App, examples                                                 |
| `e2e/`                 | Playwright walkthroughs                                                                                       |
| `vite/`                | Vite plugins: the API in dev and preview, LUX CSS, SWA headers, social meta tags                              |
| `scripts/`             | Bundle check, dependency gates, SBOM, DMN validate and deploy scripts                                         |
| `docs/superpowers/`    | Spec and plan                                                                                                 |
| `docs/roadmap.md`      | The roadmap: phases, gates, open decisions                                                                    |
| `docs/decisions/`      | Decision records, one per choice                                                                              |
| `docs/designs/`        | The wireframes of the functional design                                                                       |
| `docs/runbook.md`      | The iteration loop, setup, scenarios, review                                                                  |
| `docs/social/`         | The social cards source and its render script (`render-cards.mjs`)                                            |
| `.claude/commands/`    | `/bump-release`: cut a release and promote it to the stable site                                              |
| `.github/workflows/`   | Deploys to the acceptance and stable Static Web Apps, supply-chain checks                                     |
| `SECURITY-PIPELINE.md` | Supply-chain posture; update it when CI or dependencies change                                                |
| `docs/pa-handoff/`     | The original handoff; local only, never committed                                                             |
