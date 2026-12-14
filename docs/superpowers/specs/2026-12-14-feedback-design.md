# Feedback from testers on acc: design

Date: 14 December 2026. Issue: #20. Status: draft, for the owner's approval.

## Intent

Testers on `acc.pa.open-regels.nl` should be able to tell the team what they ran into without
leaving the page: a short description and, above all, screenshots. The feedback becomes a work
item (issue) in the GitLab project `showcases/pa` on `git.open-regels.nl` (owner,
14 December 2026). #20 said GitHub issues; that is corrected here. The reason is the same one
LVG had: GitLab accepts uploads through its API, GitHub has no API for issue attachments.

**PA ports LVG's feedback feature as built** (owner, 14 December 2026). The source is LVG's
design `lvg/docs/superpowers/specs/2026-12-05-feedback-design.md` together with the
deviations recorded in its plan `lvg/docs/superpowers/plans/2026-12-05-feedback.md`, and the
code on LVG's `acc` branch. Where this document is silent, LVG's as-built behaviour holds.
This document records what PA changes.

**Feedback lives on acc only, never on the stable release.** The code reaches `main` with
every release promotion, but the stable build has no button and no feedback code in its
bundle, and its API refuses the endpoints.

## Goals

- A `Feedback` button in PA's test band (`src/shell/TestBand.tsx`), next to
  `Opnieuw beginnen`.
- A native `<dialog>` with LVG's form in RBA's layout: three numbered cards (`Over u`,
  `Uw feedback`, `Schermafbeeldingen (niet verplicht)`), the ALTCHA check, `Versturen` and
  `Annuleren`.
- `Naam` and `E-mailadres` stay, both optional (owner, 14 December 2026): they let testers
  from outside the Tax Administration leave a way to reach them.
- Up to five screenshots, by paste, drag or file picker, scaled down in the browser.
- On submit, PA's API uploads the screenshots to `showcases/pa` and creates a work item with
  the description, the context and the screenshots inline.
- On the stable release, the feature is absent, in the bundle and in the API.

## Non-goals

- Turning feedback into GitHub issues. The owner does that by hand.
- Syncing the GitLab mirror. That stays part of a release.
- Any change to the calculation, the DMN or the citizen-facing pages.

## Anti-goals

- **Loosening the Content-Security-Policy** in `public/staticwebapp.config.json`.
- **The token in the browser.** No GitLab token, project path or base URL in `dist/`.
- **Personal data in URLs, logs or browser storage.** Name, email and description go only
  into the GitLab work item. The API never logs them. No draft in `sessionStorage`.
- **A BSN or address in what is sent.** The mock has none, and the context is the page path
  (opaque ids only), the scenario, the build, the site and the browser.

## Departure from #20

#20 said "no personal data in what is sent; the page path and the chosen scenario are enough".
The owner chose to keep the optional name and email (14 December 2026). The form says what
they are for ("Alleen als u wilt dat wij contact met u opnemen.") and who sees them
("Wat u hier invult, ziet alleen het PA-team."). The project rule stands: no personal data in
URLs, logs or browser storage.

## Approaches considered

1. **Port LVG's feature, as built. Chosen** (owner, 14 December 2026). It is proven against
   the same CSP, the same LUX setup and the same Static Web Apps host, and PA's shell is
   already a port of LVG's frame.
2. **GitHub issues.** Ruled out: no API for screenshots, and the owner chose GitLab.
3. **A hosted feedback widget.** Ruled out: it needs a looser CSP and sends data to a third
   party.
4. **A slimmer port without screenshots or without ALTCHA.** Ruled out: screenshots are the
   value of the feature, and a public endpoint that writes to GitLab needs spam protection.

## What PA changes in the port

### Names and places

| LVG                           | PA                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| `src/frame/feedback/`         | `src/shell/feedback/`                                                              |
| `StandInFrame` band           | `TestBand`'s right-hand group: `Opnieuw beginnen`, `Feedback`, then the build line |
| `LVG_OMGEVING`                | `PA_OMGEVING` (`acc`, `lokaal`, `stable`)                                          |
| `showcases/lvg`               | `showcases/pa`                                                                     |
| "… ziet alleen het LVG-team." | "… ziet alleen het PA-team."                                                       |
| `vite/lvgApiPlugin.js`        | `vite/paApiPlugin.js`                                                              |
| API 1.7.0 → 1.8.0             | API 1.4.0 → 1.5.0 (minor), with a `CHANGELOG.md` entry                             |

The client code goes in `src/api/` (`feedback.ts`, `altcha.ts`, schemas in `schemas.ts`),
the API code in `api/src/resources/` (`feedback.js`, `feedbackOmgeving.js`, `gitlab.js`),
routed in PA's router, as in LVG. The test band stays in `src/shell/`: pages, features and
components never import it.

### The acc-only switch fits PA's existing one

PA already builds the acceptance flavour separately: `VITE_SCENARIOS=aan` in the acc workflow
and in `.env.scenarios` (`--mode scenarios`), and `npm run test:e2e` builds both
`dist-scenarios/` (acc) and `dist-zonder-scenarios/` (stable). Feedback follows that pattern
instead of LVG's separate `build:feedback` mode (my call):

- **Front-end flag** `VITE_FEEDBACK=aan`: set in the build step of `azure-pa-acc.yml` (which
  also builds the previews into acc) and in `.env.scenarios`. Not in `azure-pa-stable.yml`.
  `TestBand` renders the button only when the flag is on, and loads the modal and the ALTCHA
  widget with a dynamic `import()` inside that condition, so a build without the flag has no
  feedback chunk. The check is a small function next to `scenarioKeuzeAan()`.
- **Local dev and the acc walkthrough server:** `vite.config.js` defaults `VITE_FEEDBACK` to
  `aan` in development, as it does for `VITE_SCENARIOS`. `devApiEnv` defaults
  `PA_OMGEVING=lokaal` and a fixed, non-secret `ALTCHA_HMAC_KEY` test key **only in the
  `development` and `scenarios` modes** (my call: PA's dev server already behaves like acc,
  and the key lets the ALTCHA check be solved, so `Versturen` can be used). The stable
  preview (no mode, port 4174) gets neither, so its API answers `404`, as stable does. A
  `.env.local` can override both. Without a GitLab token, sending ends in the 503 error
  state. The owner sees the success state with a `GITLAB_TOKEN` in `.env.local` (the runbook
  says how), or on acc.
- **API:** both feedback operations answer `404` (problem+json) unless `PA_OMGEVING` is `acc`
  or `lokaal`. Missing means `404`: the API fails closed.
- **Walkthroughs:** the acc server (`dist-scenarios/`, port 4173) shows the button; the
  stable server (`dist-zonder-scenarios/`, port 4174) gets an `@zonder-scenarios` test that
  the band has no `Feedback` button and that `GET /api/v1/feedback/uitdaging` answers `404`.
  The acc server runs in `scenarios` mode and so gets the defaults above. `devApiEnv` also
  reads the `ALTCHA_` and `GITLAB_` prefixes from `.env` files, so the owner can post to
  GitLab from `npm run dev`; nothing defaults a GitLab setting, and the walkthroughs never
  post to GitLab.
- **`check-bundle`:** `git.open-regels.nl` and `GITLAB_` are forbidden in every build. When
  `VITE_FEEDBACK` is not `aan`, `Feedback geven`, `/feedback` and `altcha` are forbidden too.
  The acc workflow passes `VITE_FEEDBACK: aan` to its check-bundle step; the stable workflow
  runs it without, so a stable build carrying feedback fails.

### Context sent with every submission

As LVG: `pagina` (`location.pathname`), `scenario`, `build` (`getBuildInfo()`), `site` and
`browser`, collected in the click handler, never while rendering. The environment label on the
work item comes from `PA_OMGEVING`, not from the browser.

### The contract

`POST /feedback` (`createFeedback`) and `GET /feedback/uitdaging`, under a new tag
`Testomgeving` described as "alleen beschikbaar in de acceptatieomgeving", exactly as LVG's
contract, including: `FeedbackMelding` (with `beschrijving` `pattern: '\S'`), the context
strings at most 300 characters, `inhoud` at most 2 800 000 base64 characters, the 12 MB body
cap, and the responses 201 `{ nummer }`, 400, 404, 413, 429 and 503 as problems with
`burgerActie`. Contract first, then `src/api/schemas.ts`, then `npm run lint:contract`.

### The work item in GitLab

As LVG: title `[Feedback] ` plus the first 60 characters of the description; labels
`Feedback` and the environment (`acc` or `lokaal`); a table (Naam, E-mailadres, Datum,
Omgeving, Site, Pagina, Scenario, Build, Browser), then the description and the screenshots.
User text has quick actions and mentions neutralised (a zero-width space after each `@` and
before a line-leading `/`). Timeouts: 15 s per upload, 10 s for the issue, 40 s overall.
GitLab's REST issues API creates what GitLab shows as a work item; no other API is needed.

### Settings on Azure

The owner sets them by running `scripts/set-feedback-settings.sh` (owner, 14 December 2026),
so the builder never handles the token's value. The script follows the project's rules for
owner-side steps: `set -euo pipefail`, idempotent, `--dry-run`, no secrets in the file, and a
comment block on what it changes.

On the **acc** Static Web App only, in one `az staticwebapp appsettings set` call, so the
token never goes live without the ALTCHA key:

- `PA_OMGEVING`: `acc`
- `GITLAB_TOKEN`: the project access token on `showcases/pa` the owner created
  (14 December 2026). The script reads it at a hidden prompt (`read -rs`). It never appears
  in a file, an argument on screen, shell history or the transcript.
- `GITLAB_PROJECT_PATH`: `showcases/pa`
- `ALTCHA_HMAC_KEY`: a random secret the script generates (`openssl rand -hex 32`) when the
  app has none yet. A rerun keeps the existing key.

On **stable**: `PA_OMGEVING=stable`, nothing else.

The builder states the exact app names and values before the owner runs it, and afterwards
checks with `az` that the setting names exist (not their values) and that the stable app has
no GitLab or ALTCHA settings. Whether the app restarted is checked as the global Azure rules
describe; if not, the owner restarts it.

Application settings are copied to preview environments (LVG, Task 3 Step 5), so a pull
request preview into acc posts as `acc`, which is acceptable.

The label `Feedback` exists or is created in `showcases/pa`; `acc` and `lokaal` are created by
GitLab on first use.

### Dependencies

`altcha` in the front-end and `altcha-lib` in `api/`, at the versions LVG uses if they clear
the 14-day cooldown, added with `npm install`, entered in the dependency registers and in
`SECURITY-PIPELINE.md`. New transitive peers are reported.

## Tests

As LVG's, on PA's tooling:

- **API:** handler tests with `fetch` mocked: `404` for `stable` or missing, validation, magic
  bytes, 503 without configuration and without the ALTCHA key, the upload and issue calls,
  labels, neutralised quick actions, the overall deadline, nothing personal logged, responses
  valid against the contract.
- **Front-end:** component tests with axe for each state (closed, open, filled, sending,
  success, error, ALTCHA unsolved), focus on open and close, limits, removing a screenshot,
  nothing written to storage; a unit test for the downscaling; a `TestBand` test that there is
  no button with the flag off.
- **E2E:** `e2e/feedback.spec.ts` opens the modal on desktop and mobile, fills it, adds a
  screenshot, solves the ALTCHA with the test key, sends, and expects the 503 error state; axe
  and the CSP-violation fixture in `e2e/support.ts` apply. The stable server proves the button
  is absent. Never posts to the real GitLab.

## Documentation

- `api/README.md`: the settings, and that feedback is acc only.
- `api/CHANGELOG.md`: 1.5.0.
- `docs/runbook.md`: how feedback reaches `showcases/pa`, and how local dev behaves.
- `SECURITY-PIPELINE.md`: the ALTCHA dependencies.
- #20: a comment that the target is GitLab and that name and email are kept, optional.

## Left to the builder

- The exact file split inside `src/shell/feedback/`, following LVG's.
- Fine wording of the copy, within LVG's texts with `PA` for `LVG`; the owner reviews it with
  the visual check.
- Whether the ALTCHA spike from LVG's Task 2 needs repeating: PA has the same CSP, so a
  walkthrough that solves the widget under the deployed policy is enough proof.
