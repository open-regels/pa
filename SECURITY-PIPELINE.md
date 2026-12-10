# Pipeline supply-chain posture

Policy: nothing a pipeline downloads or runs may float. Use a commit hash, digest or exact
version wherever one exists. `pa` is a sandbox, so this follows `lvg` and `ttl-editor` in a
lighter form. `main` is the stable release.

**23 `uses:` references across 8 workflows.**

## Manual prerequisites

- The Renovate GitHub App must have access to `open-regels/pa`.
- Dependabot alerts, secret scanning and push protection must be enabled.
- `SEMGREP_APP_TOKEN` must be set as a repository secret. The owner adds it; until then the
  `scan` check fails. It is not a required check yet.
- The issue labels `security` and `ci` must exist for the daily dependency audit, and
  `dependencies` for the quarterly dependency review.
- `audit`, `scan` and `lockfile-review` are meant to be required checks in the rulesets on `acc`
  and `main`. Rulesets are GitHub state, set by the owner; none is recorded here yet.

## Pinned

| Dependency                          | Pin                                        | Version | Maintained by                                  |
| ----------------------------------- | ------------------------------------------ | ------- | ---------------------------------------------- |
| `actions/checkout` (×8)             | `3d3c42e5aac5ba805825da76410c181273ba90b1` | v7.0.1  | Renovate                                       |
| `actions/setup-node` (×9)           | `949feb2413d6458794dcd2491c4babbbce0c15c1` | v7.1.0  | Renovate                                       |
| `actions/upload-artifact`           | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` | v7.0.2  | Renovate                                       |
| `Azure/static-web-apps-deploy` (×4) | `4d27395796ac319302594769cfe812bd207490b1` | v1      | manual, because Renovate would pick a 2021 tag |
| `zizmorcore/zizmor-action`          | `1b4550e929643b8b26a62303c6bd64814271a4f1` | v0.9.2  | Renovate                                       |
| zizmor (the audit tool)             | `version: '1.29.0'` in `zizmor.yml`        | 1.29.0  | Renovate; merge the action update first        |
| semgrep                             | `semgrep==1.176.1` in `semgrep.yml`        | 1.176.1 | manual                                         |
| renovate config validator           | `renovate@44.50.3` in `zizmor.yml`         | 44.50.3 | manual                                         |
| npm dependencies                    | `package-lock.json` integrity hashes       | 3       | Renovate                                       |
| PA API dependencies                 | `api/package-lock.json` integrity hashes   | 3       | Renovate                                       |
| API Design Rules ruleset            | vendored as `api/.spectral.yaml`           | dated   | manual, refreshed each iteration (runbook)     |

`npm run check-supply-chain` compares this table with the workflows and resolves each hash
against GitHub. When Renovate updates an action, update its row on the same branch before
merging.

## What runs where

| Where                                                   | What                                                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| pre-commit                                              | `lint-staged` on the staged files                                                                                         |
| pre-push                                                | `deps:check` (install matches the lockfile), lint, typecheck, front-end tests, API tests, `lint:contract`, `check-format` |
| pull request, push to `acc` and `main`                  | `audit` (`zizmor.yml`), `scan` (`semgrep.yml`), `lockfile-review` (`zizmor.yml`, pull requests only)                      |
| `main` push and pull requests touching the SBOM tooling | `release-sbom` (`sbom.yml`)                                                                                               |
| daily and by hand                                       | `dependency-audit` (`dependency-audit.yml`)                                                                               |
| quarterly and by hand                                   | `dependency-review` (`dependency-review.yml`)                                                                             |

## Checks

| Check                     | Workflow                | Covers                                                                                                                              |
| ------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `audit`                   | `zizmor.yml`            | Workflow analysis (zizmor), Renovate config, lockfile against `package.json`, formatting, registry signatures, pin truth            |
| `scan`                    | `semgrep.yml`           | Semgrep Code and Supply Chain, `semgrep ci --no-suppress-errors`                                                                    |
| `lockfile-review`         | `zizmor.yml`            | What a pull request changes in either lockfile, and the dependency register gate on it                                              |
| `lockfile-review-comment` | `zizmor.yml`            | Posts the one review comment; holds the write token and runs no repository code                                                     |
| `release-sbom`            | `sbom.yml`              | The release SBOMs of both projects: strict on a release pull request, present on a promotion; not a merge check                     |
| `dependency-audit`        | `dependency-audit.yml`  | Daily audit of `acc` and `main`: fails on a high or critical advisory in shipped dependencies; development-only findings are listed |
| `dependency-review`       | `dependency-review.yml` | Quarterly maintenance review of both projects' direct dependencies, as an issue labelled `dependencies`; never fails                |

Required checks match by job name, so renaming a job means updating the rulesets.

`release-sbom` runs on a pull request only when it touches `sbom.yml`, the SBOM tooling or an SBOM
file. Its strict `--check` applies only to a pull request that adds or changes an SBOM file, so
until the first release (Task 40) it generates and uploads the documents and checks nothing
against committed ones. On a push to `main` it needs `docs/sbom/pa-<version>.cdx.json` and
`api/docs/sbom/pa-api-<version>.cdx.json` to exist.

## Install scripts

`strict-allow-scripts=true` in both `.npmrc` files makes npm (11.19) fail an install when a dependency has an install script that `allowScripts` in `package.json` does not list, instead of running it with a notice; entries set to `false` are always skipped. Denied: `@parcel/watcher` (root; optional native file watcher, its prebuilt binaries come as optional packages), `@scarf/scarf` (api; analytics ping on install), and `fsevents` (both; macOS-only, ships a prebuilt binary). A new install script fails the install until it is reviewed and listed.

## Playwright's browser

`@playwright/test` and `@axe-core/playwright` are development dependencies, locked like the
others; neither has an install script. The Chromium the walkthroughs (`npm run test:e2e`) drive
is not an npm package: `npx playwright install chromium` downloads it from Playwright's CDN, at
the revision the locked `playwright-core` names, so the lockfile does not cover it. No workflow
runs the walkthroughs or downloads a browser yet.

## The 14-day cooldown

Package versions younger than 14 days are not taken.

- `.npmrc` and `api/.npmrc` carry `min-release-age=14`, which npm enforces on `npm install` and
  `npm update` from npm 11.10. Renovate leaves the cutoff to it, and adds its own
  `minimumReleaseAge` for the updates it proposes.
- `npm ci` ignores the setting on purpose and installs the lockfile as it is. So the lockfile
  changes only through a pull request, and `lockfile-review` checks that every version the
  pull request adds or changes is at least 14 days old, whatever wrote the lockfile.
- **The one exception:** an urgent security fix may skip the cooldown. Set the min-release-age
  flag to zero days on that one command line, never in `.npmrc`, and say why in the pull
  request. Renovate's security pull requests (author `renovate[bot]`, label `security`, put on
  by `renovate[bot]`) pass the gate by themselves, and the version is logged under _Cooldown
  exceptions_ in the comment. A person's exception is a `cooldownOverrides` entry in the
  register that cites an open issue.

## The dependency register gate

Every new direct dependency needs an entry in its project's register in the same pull request: a
verdict and a reason for each of the six criteria, the version assessed, and an outcome. The
criteria are linked-data-explorer's `docs/dependency-criteria.md`.

| Project | Lockfile                | Register                       |
| ------- | ----------------------- | ------------------------------ |
| app     | `package-lock.json`     | `dependency-register.json`     |
| api     | `api/package-lock.json` | `api/dependency-register.json` |

`lockfile-review.json` holds the policy both share: the licence allow-list and
`minReleaseAgeDays` (14). The job in `zizmor.yml` makes one pass per project. Each first checks
its register, even when its lockfile is unchanged. Then `scripts/lockfile-diff.mjs` compares the
lockfile with the base (new packages, new origins, integrity, install scripts, licences off the
allow-list), and `scripts/dependency-gate.mjs` checks every new direct dependency against its
register entry and every added or changed version against the cooldown. The job fails on the
worse of the two passes. The licence allow-list only prompts a review; it does not fail the check.

Known limits: the job runs the pull request's own copy of the gate, so a pull request can weaken
it by editing it; the diff shows that. A lockfile entry hand-marked `"inBundle": true` skips the
origin, integrity and cooldown checks. The job reviews exactly two lockfiles, `.` and `api/`.

## The bundle check

`npm run check-bundle` runs after the build and fails when `dist/` contains
`operaton.open-regels.nl`, `localhost:8081` or `demo:demo`: no Operaton address or login reaches
the browser. Operaton is called from `api/` only.

## Release SBOM

CycloneDX, production dependencies only, read from the lockfile without installing, one per
project: `docs/sbom/pa-<version>.cdx.json` (CalVer, `YYYY.MM.patch`) and
`api/docs/sbom/pa-api-<version>.cdx.json` (the API contract version). `npm run sbom` writes both
and `npm run sbom:check` checks them. They are committed at the release (Task 40). Both
documents are also uploaded as a workflow artifact, kept at most 90 days; the committed copy is
the durable one.

The workflow pins Node 24.22.2, which bundles the same npm as `.nvmrc`. A different npm can
write a different document from the same lockfile, so when Renovate moves the Node pin in
`sbom.yml`, move `.nvmrc` with it.

## Deploy workflows

`azure-pa-acc.yml` deploys `acc` to the `pa-acc` Static Web App (acc.pa.open-regels.nl) and
`azure-pa-stable.yml` deploys `main`, the stable release, to `pa-stable` (pa.open-regels.nl). Both run on
pushes and on pull requests (previews). Each builds from the lockfile (`npm ci`, front end on the
Node in `.nvmrc`, API on Node 22), runs lint, typecheck, `npm test`, the build, `check-bundle`,
`lint:contract` and `test:api`, removes the API development dependencies and uploads the built
output and the API with `Azure/static-web-apps-deploy` (`skip_app_build`, `skip_api_build`). Only the
acceptance build sets `VITE_SCENARIOS=aan`. Each build sets `VITE_SITE_URL` to its site
(`https://acc.pa.open-regels.nl`, `https://pa.open-regels.nl`); from it the acceptance build marks
the tab title with `ACC`, in `index.html` and on every page, as LVG does. The deploy tokens are the repository secrets
`AZURE_STATIC_WEB_APPS_API_TOKEN_PA_ACC` and `AZURE_STATIC_WEB_APPS_API_TOKEN_PA_STABLE`. The jobs
are named `Build and deploy ACC` and `Build and deploy stable`; a ruleset requiring them matches by
name. The acceptance workflow filters pull requests in a `changes` job rather than in its trigger,
so its required check always reports.

`close-preview-environments.yml` closes the preview environment of a pull request when it closes.
GitHub skips it for a pull request with a merge conflict, so `npm run check-previews` (read-only,
needs an Azure login) lists previews whose pull request is no longer open and prints the delete
command.

### Why `Azure/static-web-apps-deploy` is pinned by hand

The action publishes `v1` twice: as a tag, which points to `1a947af9992250f3bc2e68ad0754c0b0c11566c9`
(committed 3 March 2021), and as a branch, whose head is `4d27395796ac319302594769cfe812bd207490b1`
(committed 11 September 2024). The only tags the repository has are `v1` and `v0.0.1-preview`. The
workflows pin the branch head. Renovate's `github-tags` datasource resolves `v1` to the tag, so an
automated digest update would move the pin back from the 2024 code to the 2021 code without any
warning. `renovate.json` therefore disables updates for this action; the pin is changed by hand,
and its row in the table above says so. Checked against the GitHub API on 10 December 2026.

## Accepted advisories

Both are development-only and not in the shipped bundle.

| Package (version)   | Through                   | Decision and reason                                                                                                                                                        | Revisit when                                                             |
| ------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `cross-spawn` 7.0.6 | ESLint                    | Accepted. The fixed release is inside the cooldown. Plan: an npm override to `^7.1.2` after 13 December 2026, when it clears the cooldown (owner agreed 10 December 2026). | 13 December 2026                                                         |
| `glob` (moderate)   | `@stoplight/spectral-cli` | Accepted. The fix requires a forced downgrade of the linter.                                                                                                               | `@stoplight/spectral-cli` ships a release that depends on a fixed `glob` |

Semgrep Supply Chain findings have no inline suppression. They are triaged in the Semgrep UI with
a comment, and this table is the record: a finding marked ignored there without a row here is a
gap.
