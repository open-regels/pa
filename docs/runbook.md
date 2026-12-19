# Runbook: Persoonlijke Assistent

How design and build move in iterations, how to run PA locally, and how to review a change.
Each iteration follows the same loop and ends with an entry in the log at the bottom.

## Roles

| Role        | Who                                  | Does                                                                             |
| ----------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| Owner       | Steven Gort (ICTU)                   | Decides scope, approves commits, merges, checks the UI, deploys the DMN publicly |
| Design      | J.A. Lukkien and the PA project team | The functional design and its wireframes                                         |
| Fiscal team | To be named                          | Confirms the rules and certifies the parameter set                               |
| Builder     | Claude Code session                  | Implements the plan under `CLAUDE.md`; never commits unasked                     |

## The iteration loop

1. **Collect the input.** A new version of the functional design, review remarks, answers
   from the fiscal team. Note what is not in a document in the log entry.
2. **Compare.** The builder lists every difference between the input and the spec: copy,
   fields, rules, parameters, screens. Differences become questions to the owner, one at a
   time.
3. **Update the spec** in place: decisions, screens, errata, "Open questions". A new spec file
   only for a change of direction.
4. **Plan.** Add parts and tasks to the plan, numbered on. Done parts stay, ticked. Contract
   first, then the DMN and the API, then the pages.
5. **Build.** Branch from `acc`, one pull request per part.
6. **Review on the preview** with the checklist below.
7. **Merge and log.** After a merge to `acc`, add the log entry. Promote to `main` after a
   release (below).

## Release

As LVG: every promotion to `main` is a release with a CalVer version (`YYYY.MM.patch`) set by
hand in the root `package.json` and `package-lock.json` (never `npm version`), and an SBOM per
project (`npm run sbom`, `npm run sbom:check`), cut in a small pull request into `acc`. The
API's version is the contract version and moves only with the contract. Then a pull request
from `acc` to `main`. The command `/bump-release` (`.claude/commands/bump-release.md`) holds the
steps, with the checks on both sites and the GitLab mirror.

## Local setup

Prerequisites: Node.js as in `.nvmrc` with npm 11.10 or newer; a local Operaton on
`http://localhost:8081` (2.1.5); the Linked Data Explorer backend on `http://localhost:3001`
for DMN validation.

```bash
npm ci
npm ci --prefix api
npx playwright install chromium   # once, for the walkthroughs
bash scripts/deploy-dmn-local.sh  # validates with the LDE first
npm run dev
```

The app runs on http://localhost:5173, the PA API on http://localhost:5173/api/v1/.
Changes in `api/` need a dev server restart.

Settings in `.env.local` (never committed):

| Variable                  | Default                             | Purpose                                                             |
| ------------------------- | ----------------------------------- | ------------------------------------------------------------------- |
| `OPERATON_BASE_URL`       | `http://localhost:8081/engine-rest` | The Operaton the API calls                                          |
| `OPERATON_USER`           | `demo`, local engine only           | Local Operaton login, server side only                              |
| `OPERATON_PASSWORD`       | `demo`, local engine only           | Local Operaton login, server side only                              |
| `PA_SCENARIOS`            | `on`                                | Lets `X-PA-Scenario` choose a scenario                              |
| `LDE_BASE_URL`            | `http://localhost:3001/v1`          | The DMN validator                                                   |
| `VITE_SCENARIOS`          | `aan` locally                       | Shows the scenario switch in the band                               |
| `REGELVERSIES_SPARQL_URL` | None                                | The published versions of the rules; only read with a public engine |

To try the real publication locally, set `OPERATON_BASE_URL` to the public engine's
`https://operaton.open-regels.nl/engine-rest` and `REGELVERSIES_SPARQL_URL` to the address in
`scripts/set-regelversies-setting.sh`, and restart the dev server.

The feedback settings below are set in `.env.local` locally (the defaults apply in the dev server
and the walkthroughs' scenarios preview only) and as app settings on the acceptance Static Web
App, except `VITE_FEEDBACK`, which is a build variable:

| Variable              | Default                                    | Purpose                                             |
| --------------------- | ------------------------------------------ | --------------------------------------------------- |
| `VITE_FEEDBACK`       | `aan` locally; the acc workflow's build    | Builds the `Feedback` button into the band          |
| `PA_OMGEVING`         | `lokaal` locally; app setting `acc`        | Switches the feedback API on; the work item's label |
| `ALTCHA_HMAC_KEY`     | A development key locally; app setting     | Signs and verifies the ALTCHA check; secret on acc  |
| `GITLAB_TOKEN`        | None; dev server only locally; app setting | Project access token on `showcases/pa`; secret      |
| `GITLAB_PROJECT_PATH` | None; dev server only locally; app setting | The GitLab project, `showcases/pa`                  |
| `GITLAB_BASE_URL`     | `https://git.open-regels.nl`               | The GitLab server; optional                         |

### Feedback in the test band (acc only)

The `Feedback` button in the yellow band exists on the acceptance site only. A tester's message
goes to the API (`POST /api/v1/feedback`), which creates a work item in the GitLab project
`showcases/pa` with the labels `Feedback` and `acc`, and uploads up to five screenshots as
attachments. The tester first ticks an ALTCHA check, and the API refuses more than 10 messages in
15 minutes from one address. The settings are in `api/README.md` ("Feedback (acc only)"); the
`scripts/set-feedback-settings.sh` script sets them on the acceptance Static Web App, and the
label `Feedback` must exist in `showcases/pa`. The stable release has no feedback.

Local development needs nothing for the form itself: `npm run dev` runs in the `development`
mode, which has the same defaults as the walkthroughs' scenarios mode: it shows the button,
switches the API on (`PA_OMGEVING=lokaal`) and signs the ALTCHA check with a development key.
Without `GITLAB_TOKEN` and `GITLAB_PROJECT_PATH`, sending ends in the error "Probeer het later
opnieuw."; with both in `.env.local` (a token of your own, Reporter on the project) the dev
server posts real work items, labelled `lokaal`. Restart the dev server after changing
`.env.local`. Only the dev server reads `GITLAB_` settings: the walkthroughs' previews never do,
so `npm run test:e2e` expects the error even with a token in `.env.local`. Keep `PA_OMGEVING` out
of `.env.local`: it would also reach the stable preview (port 4174), whose walkthrough expects the
feedback routes to answer 404.

### Feedback on acc: app settings

The owner runs `bash scripts/set-feedback-settings.sh` (it asks for the GitLab token; try it with
`--dry-run` first). The builder then checks:

1. The setting names, never the values:
   `az staticwebapp appsettings list -n pa-acc -g RONL-Preproduction --subscription "PDR - C1380" --query "keys(properties)" -o tsv`
   (and the same for `pa-stable`, which has `PA_OMGEVING` only).
2. Whether the API picked them up: `GET https://acc.pa.open-regels.nl/api/v1/feedback/uitdaging`
   answers 200 instead of 404 or 503, or send one feedback message on acc and find its work item
   in `showcases/pa`.

Static Web Apps has no restart command: settings reach new function instances. If the API still
answers with the old settings, a redeploy forces it: re-run the acc workflow
(`azure-pa-acc.yml`).

### The published versions of the rules

Both sites calculate with the version of the rules that is published as the current one
(`api/README.md`, "The version of the rules"). The owner sets the address once, with
`bash scripts/set-regelversies-setting.sh` (try `--dry-run` first), **before** the first version of PA
that reads it is deployed. How to publish a version: `publications/README.md`.

After a publication, wait 5 minutes and look at `/uitleg/gegevens-en-regels` on the site:
`Rekenregels` shows the number. When the pages say "De berekening is nu niet beschikbaar" (503):

1. `GET /api/v1/regelversies` on the site. A 503 there means that the list is the problem, not the
   engine. The function's log has the reason in one line, "the published versions were not read".
   - "is not set to an https address": the setting is missing.
   - "published more than once": TriplyDB holds two graphs with this service. Delete the older one.
   - "does not have one current version", or "has no valid …": publish the version again.
2. When the list is there, compare the deployment id in the publication with the engine:
   `https://operaton.open-regels.nl/engine-rest/decision-definition?deploymentId=<id>`. It has to give
   `pa_prognose_2026` with the published number as `versionTag`. If not, deploy from the TTL App and
   publish again.

A running API keeps the last good list for up to 24 hours. After a faulty publication a site can
therefore go on with the earlier version, while a new function instance gives the 503.

## The DMN

- `dmn/pa_prognose_2026.dmn` holds every decision and the parameter set `2026.2`.
- `npm run validate:dmn` sends each file to the Linked Data Explorer's
  `POST /v1/dmns/validate`. Errors block a deployment; warnings print. If the LDE does not
  answer, ask the owner to start it. CI runs the same check against the LDE's published image.
- `bash scripts/deploy-dmn-local.sh` validates, then deploys to `localhost:8081` only: the current
  version from `dmn/`, and the other versions from `publications/`.
- `npm run test:dmn` runs the DMN tests against the local engine (in CI: an Operaton
  container). It deploys test copies under `pa-dmn-test-*` and refuses any non-local host. It
  compares every outcome, and 300 generated cases, with edge-rule-engine; a difference fails.
- The owner deploys to `operaton.open-regels.nl` with `bash scripts/deploy-dmn-public.sh`
  (validates first; `--dry-run`; `--evaluate` checks Bram on the deployed version without
  deploying). `dmn/README.md` records each public version and its validation result. PA does not use
  that deployment until it is published in the TTL App.

## Scenarios

The band has a scenario switch where the build has `VITE_SCENARIOS=aan` (acc, previews,
local). It sends `X-PA-Scenario`, which the API honours only with `PA_SCENARIOS=on`. The
stable release has neither. The default is `bram`.

| Scenario       | Test | What you see                                                          | Status           |
| -------------- | ---- | --------------------------------------------------------------------- | ---------------- |
| `bram`         | T01  | AOW and two pensions, LHK at three payers; add the lijfrente yourself | INDICATIEF       |
| `lhk-een`      | T02  | AOW and two pensions, LHK only at SVB; no signal, still a balance     | INDICATIEF       |
| `lhk-onbekend` | T05  | LHK unknown at Recycle Steel; never read as "nee"                     | INDICATIEF       |
| `lh-ontbreekt` | T08  | Withheld loonheffing missing at Metabo                                | NIET_BEREKENBAAR |

To add a scenario, add it to `api/src/mock/scenarios.js`, the switch and this table.

### A sandbox per browser tab

As LVG: the API client keeps a random id in `sessionStorage` (`pa-sessie`) and sends it as
`X-PA-Sessie`. The API keeps the tab's added lijfrente, its confirmation and its LHK answers in
memory, per session and scenario, for at most 1,000 sessions. `Opnieuw beginnen` starts a new
session. A new tab or a private window starts its own. Requests without the header share one
sandbox.

## Checks

| Command                 | What it checks                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm test`              | Front-end tests, axe on every component and page                                                        |
| `npm run test:api`      | API tests, every response against the contract                                                          |
| `npm run test:dmn`      | Golden values, scenarios, T09, T10, T12, BEREKEND path, replay; every outcome equal on edge-rule-engine |
| `npm run validate:dmn`  | The DMN against the Linked Data Explorer validator                                                      |
| `npm run lint:contract` | `api/openapi.yaml` against the API Design Rules                                                         |
| `npm run lint`          | ESLint without warnings; layer and shell rules                                                          |
| `npm run typecheck`     | TypeScript, strict                                                                                      |
| `npm run test:e2e`      | Walkthroughs with axe and the CSP check                                                                 |
| `npm run check-format`  | Prettier                                                                                                |
| `npm run build`         | Production build                                                                                        |
| `npm run check-bundle`  | No Operaton URL or local login in `dist/`                                                               |

The pre-push hook runs the dependency check, lint, type-check, both front-end and API tests,
the contract lint and the format check. The deploy workflows also run the DMN tests and the
walkthroughs.

## Review checklist for a preview

- [ ] Each changed screen at 1440 px and 375 px against the wireframe and the spec's copy.
- [ ] The browser console: no Content Security Policy errors.
- [ ] The four scenarios: the statuses as in the table above; NIET_BEREKENBAAR shows no amount
      on screens 4 to 8.
- [ ] Bram end to end: add the lijfrente, confirm, see € 10.635,49 INDICATIEF, choose another
      payer in scenario B, end on the next step.
- [ ] `Opnieuw beginnen` removes the lijfrente.
- [ ] Keyboard only: every control reachable, focus visible, H1 focused after navigation.
- [ ] One screen with a screen reader (NVDA): headings, status labels, the breakdown table.
- [ ] Zoom to 200 %: nothing cut off.
- [ ] Link previews: a preview of a pull request carries the acceptance card. After the merge to
      `acc`, check `https://acc.pa.open-regels.nl/` in the LinkedIn Post Inspector
      (`og-image-acc.png`); after the promotion to `main`, `https://pa.open-regels.nl/`
      (`og-image-stable.png`).
- [ ] Note every difference in the log, with screen and width.

## Waiting on others

| Item                                                        | From        | Blocks                            |
| ----------------------------------------------------------- | ----------- | --------------------------------- |
| Certification of parameter set 2026.2                       | Fiscal team | BEREKEND for any real result (D5) |
| The credit split at the AOW age; the conflicting fisin page | Fiscal team | Spec open questions 8 and 9       |
| Review of the B1 copy                                       | Design team | Final copy (open question 1)      |

## Iteration log

Newest first.

### Published versions of the rules — 19 December 2026

- **Input:** the roadmap (`docs/roadmap.md`), phase 0, jobs 1 and 2.
- **Decisions:** the publication in TriplyDB decides which version of the rules PA uses, not the
  newest deployment on Operaton. 2026.2 is the current version; 2026.1 is a fictional earlier one
  with a made-up Zvw exemption, to compare with. See
  `docs/superpowers/specs/2026-12-19-published-versions-design.md`.
- **Job 1, every DMN outcome checked twice:** CI validates the DMN with the Linked Data Explorer
  (#32, #35) and compares every DMN test and 300 generated cases on Operaton and edge-rule-engine
  (#34).
- **Job 2, PA follows the published versions:** the rules as `.ttl` publications (#29, #30, #38),
  the version numbers (#37), and the version list, the notice with fictional rules and the
  comparison on screen 6c (#36, #39). Contract 1.6.0. Bram's amounts do not change.
- **Outside PA:** the TTL App publishes a version list (ttl-editor #339), and publishing again
  replaces the earlier graph (linked-data-explorer #481).
- **Setting:** `REGELVERSIES_SPARQL_URL` on `pa-acc` and `pa-stable`, set by the owner on
  19 December 2026 with `scripts/set-regelversies-setting.sh`.
- **Release 2026.12.1:** the two jobs above, and the feedback form of the entry below, which stays
  off on the stable site. It is the first release cut with `/bump-release`.
- **Open:** screen 1 would show a fictional bracket limit without a notice if a fictional version
  were ever the current one. When a version is published while somebody is on a page, that page can
  mix two versions until a reload.

### Feedback on acc — 14 December 2026

- **Input:** issue #20, corrected by the owner: feedback goes to work items in the GitLab
  project `showcases/pa`, not to GitHub issues. GitLab accepts screenshot uploads through its
  API; LVG does the same.
- **Decisions:** port LVG's feedback as built; name and email stay optional, so testers outside
  the Tax Administration can leave a way to reach them; the app settings are set with
  `scripts/set-feedback-settings.sh`. See `docs/superpowers/specs/2026-12-14-feedback-design.md`.
- **Differences from LVG:** each solved ALTCHA check works once; the form checks the email
  format on its field; while sending, `Versturen` shows a spinner and a status line. Recorded in
  `docs/superpowers/plans/2026-12-14-feedback.md`. The same follow-ups are filed for LVG in
  open-regels/lvg#68.
- **Shipped to `acc`:** #25 (contract 1.5.0) and #26 on 14 December 2026; the owner set the
  settings on `pa-acc`. The stable release has no feedback code, and its feedback routes answer 404.
- **Measured:** sending takes one to about nine seconds, nearly all of it the screenshot upload
  from the API to GitLab; LVG, on the same Free plan, behaves the same.

### Baseline — started 9 December 2026

- **Input:** the handoff of 9 December 2026 (decisions D1–D11, open points O1–O9), the
  functional design v0.2 and its wireframes, the LVG repository on `acc`.
- **Decisions:** O1–O9 answered by the owner on 9 December 2026; one entry decision returning
  a context; DMN tests against a real Operaton; rounding per component; on 10 December 2026,
  DMN validation with the Linked Data Explorer before every deployment. See the spec,
  "Decisions".
- **Repository:** `open-regels/pa` created, bootstrap commit on `acc` and `main`, rulesets
  without required checks yet.
- **Plan:** Parts 0 to 8 of `docs/superpowers/plans/2026-12-09-pa-baseline.md`.
- **Shipped to `acc`:** Parts 1 to 3 on 10 December 2026 (#2, #7, #8, #10, #12), Part 4, the
  DMN `pa_prognose_2026` on Operaton (#14), and Part 5, the front end and shell (#15), the same
  day; on 11 December 2026 Part 6, the eight screens on contract 1.4.0 (#17), Part 7, the
  walkthroughs with axe and a CSP check (#18), Part 8, the DMN tests and walkthroughs in CI
  against a throwaway Operaton 2.1.5 (#19), and the social cards, Task 39a (#21).
- **Differences from the design, decided while building:** under NIET_BEREKENBAAR, screens 5
  to 8 form one route; `Wat ontbreekt er?` is a heading on screens 4, 5 and 7; the trace on 6b
  names each value's unit and reads an empty end date as `Geen einddatum`; screen 4 shows what
  the sources delivered, even under NIET_BEREKENBAAR, but no calculated amount. Recorded in the
  plan under Tasks 28 to 34 and in the spec.
- **Sites:** `acc.pa.open-regels.nl` and `pa.open-regels.nl` bound on 11 December 2026, with
  managed certificates; the stable Static Web App has no `PA_SCENARIOS`, so its API ignores a
  chosen scenario.
- **Release 2026.12.0:** cut in #22 with the SBOMs of both projects and the README; promoted to
  `main` in #23 on 11 December 2026. The GitLab mirror has `acc` and `main`. The owner checked
  both link previews in the LinkedIn Post Inspector.
- **User test:** colleagues with tax expertise test on `acc`, with a briefing in Dutch:
  [Persoonlijke Assistent: wat er staat, voor de gebruikerstest](https://claude.ai/artifact/W6aNYnGU8rM9JQgdoj1Uxb).
- **Open:** spec open questions 1 to 10 (copy review, certifying parameter set 2026.2, the
  withholding model, rounding, the credit split and the conflicting fisin page among them); the
  delivery-channel field (#13). The feedback button (#20) was built later; see the entry above.
