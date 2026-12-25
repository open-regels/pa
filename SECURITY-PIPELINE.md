# Pipeline supply-chain posture

Policy: nothing a pipeline downloads or runs may float. Use a commit hash, digest or exact
version wherever one exists. `pa` is a sandbox, so this follows `lvg` and `ttl-editor` in a
lighter form. `main` is the stable release.

**25 `uses:` references across 8 workflows.**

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

| Dependency                          | Pin                                                                                                                 | Version   | Maintained by                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------- |
| `actions/checkout` (×8)             | `3d3c42e5aac5ba805825da76410c181273ba90b1`                                                                          | v7.0.1    | Renovate                                                                     |
| `actions/setup-node` (×9)           | `949feb2413d6458794dcd2491c4babbbce0c15c1`                                                                          | v7.1.0    | Renovate                                                                     |
| `actions/upload-artifact` (×3)      | `cf430e030ddbb5b0abf93d22962f4752f3646cd9`                                                                          | v7.0.2    | Renovate                                                                     |
| `Azure/static-web-apps-deploy` (×4) | `4d27395796ac319302594769cfe812bd207490b1`                                                                          | v1        | manual, because Renovate would pick a 2021 tag                               |
| `zizmorcore/zizmor-action`          | `1b4550e929643b8b26a62303c6bd64814271a4f1`                                                                          | v0.9.2    | Renovate                                                                     |
| zizmor (the audit tool)             | `version: '1.29.0'` in `zizmor.yml`                                                                                 | 1.29.0    | Renovate; merge the action update first                                      |
| semgrep                             | `semgrep==1.176.1` in `semgrep.yml`                                                                                 | 1.176.1   | manual                                                                       |
| renovate config validator           | `renovate@44.50.3` in `zizmor.yml`                                                                                  | 44.50.3   | manual                                                                       |
| Operaton test engine image (×2)     | `operaton/operaton:2.1.5@sha256:ed5d68637e2024dee93c3de19472d3ba4e835073c7c8d66f2bd3f36c15616892`                   | 2.1.5     | manual; the version of the local engine and of `acc.operaton.open-regels.nl` |
| LDE backend image (×2)              | `ghcr.io/open-regels/lde-backend:2026.12.6@sha256:adec8c1def0732bbb5474967f9ff451a3c6942da536c85888f6515639aadbcd3` | 2026.12.6 | manual; a stable release of linked-data-explorer                             |
| npm dependencies                    | `package-lock.json` integrity hashes                                                                                | 3         | Renovate                                                                     |
| PA API dependencies                 | `api/package-lock.json` integrity hashes                                                                            | 3         | Renovate                                                                     |
| API Design Rules ruleset            | vendored as `api/.spectral.yaml`                                                                                    | dated     | manual, refreshed each iteration (runbook)                                   |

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
| `lockfile-review`         | `zizmor.yml`            | What a pull request changes in either lockfile or `package.json`, and the dependency register gate on it                            |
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
the revision the locked `playwright-core` names, so the lockfile does not cover it. Both deploy
workflows run the walkthroughs and download it with `npx --no -- playwright install --with-deps
chromium`: `--no` makes npx run the locked Playwright and never fetch another, and `--with-deps`
installs the browser's system libraries from the runner's Ubuntu archive. The browser is not
cached between runs, so every run takes the revision the lockfile names.

## The test engine in CI

Both deploy workflows run a throwaway Operaton as a service container of the build job, on the
runner's loopback (`127.0.0.1:8080`), and next to it the backend of the Linked Data Explorer (LDE,
`127.0.0.1:3001`), which validates the model. Both live as long as the job; nothing in them is kept.

- **Pin.** `operaton/operaton:2.1.5`, pinned by the digest of its multi-arch index
  (`sha256:ed5d68637e2024dee93c3de19472d3ba4e835073c7c8d66f2bd3f36c15616892`; the runner pulls the
  `linux/amd64` manifest it lists). Read from Docker Hub's registry API on 11 December 2026:
  `HEAD /v2/operaton/operaton/manifests/2.1.5` with an OCI index `Accept` header answers that
  `Docker-Content-Digest`, and the SHA-256 of the body is the same. It is the image the owner's local
  Operaton runs. Docker Hub tags can be moved, so the digest, not the tag, decides what runs. The
  pin is changed by hand, with this section, when the local engine moves to another version:
  `renovate.json` disables updates for `operaton/operaton` (Renovate's `github-actions` manager
  would otherwise propose newer tags for a `services:` image). `check-supply-chain` checks
  `uses:` references only, so it does not compare the digest in the two workflows with this
  section (a follow-up); zizmor's `unpinned-images` audit checks that the image carries a digest.
- **Configuration.** As the local engine: `JAVA_OPTS` turns the REST login and authorization on
  and the example application off. The login is the image's built-in admin `demo`/`demo`, which
  the API and the DMN tests use for a local engine by default. It is written in the workflow on
  purpose: it guards nothing outside the job, so it is not a repository secret.
- **The LDE backend.** The published image `ghcr.io/open-regels/lde-backend`, pinned by version and
  digest to a stable release and changed by hand, with the table above (`renovate.json` disables
  updates). It runs without a login, a database or an engine, and its TriplyDB and
  Operaton addresses are `.invalid`, so it has no secrets and calls nothing. The image has a health check: the runner waits for it
  in "Initialize containers" and fails the job there, with the container's log, when the LDE does not
  start. The job's own wait, at most two minutes, is the backstop.
- **Order**, after the front-end tests and before the build: wait for the engine (at most five
  minutes) and the LDE, `npm run validate:dmn`, `npm run test:dmn` (the DMN tests' own decision keys),
  `npm run deploy:dmn:test --prefix api` (the model in `dmn/` under its production keys,
  deployment `pa-dmn-test-walkthroughs`), then `npm run test:e2e` with `PA_E2E_ENGINE_REQUIRED=1`, which turns
  the engine walkthroughs' skip into a failure. `OPERATON_BASE_URL` is `http://localhost:8080/engine-rest` for the last three. Any failure stops the job before it deploys.
  The job is capped at 60 minutes, the engine wait at 6, the LDE wait at 3 and the walkthroughs at 30.
- **Report on failure.** When the walkthroughs fail, `actions/upload-artifact` uploads
  `playwright-report/` and `test-results/` (the traces Playwright keeps on failure) as
  `playwright-report-<attempt>`, kept 7 days and readable by anyone who can read the repository.
  The pages hold the mock's data only; the API's calls to the engine, with its login, are made
  server-side and are not in a browser trace.
- **The throwaway guard.** `deploy:dmn:test` does not validate by itself; in CI the validation step
  runs before it.
  It (`api/test/dmn/wegwerp.js`) refuses unless `PA_THROWAWAY_ENGINE=1` is set,
  `OPERATON_BASE_URL` is set explicitly (no default) to `localhost` or `127.0.0.1`, and the
  engine holds no deployment named `pa-dmn`, the PA's own, which marks an engine in use (one
  read-only `GET /deployment?name=pa-dmn` first; other deployments, such as an image's examples,
  are ignored). So it never deploys an unvalidated model under the production keys to the owner's
  local engine.
- **What ships** is unchanged: `dist/` from `npm run build` and `api/`. The walkthroughs build into
  `dist-scenarios/` and `dist-zonder-scenarios/`, which are never deployed. The engine's address
  and login never reach `dist/` (`npm run check-bundle`).

## The 14-day cooldown

Package versions younger than 14 days are not taken.

- `.npmrc` and `api/.npmrc` carry `min-release-age=14`, which npm enforces on `npm install` and
  `npm update` from npm 11.10. Renovate leaves the cutoff to it, and adds its own
  `minimumReleaseAge` for the updates it proposes.
- `npm ci` ignores the setting on purpose and installs the lockfile as it is. So the lockfile
  changes only through a pull request, and `lockfile-review` checks that every version the
  pull request adds or changes is at least 14 days old, whatever wrote the lockfile.
- **The standing exception:** an urgent security fix may skip the cooldown. Set the min-release-age
  flag to zero days on that one command line, never in `.npmrc`, and say why in the pull
  request. Renovate's security pull requests (author `renovate[bot]`, label `security`, put on
  by `renovate[bot]`) pass the gate by themselves, and the version is logged under _Cooldown
  exceptions_ in the comment. A person's exception is a `cooldownOverrides` entry in the
  register that cites an open issue.
- **Our own package, once:** `@open-regels/edge-rule-engine` 0.2.0, the second engine of the DMN
  tests (development only), was taken on the day it was published, by the owner's decision of
  18 December 2026. It is built by GitHub Actions with npm provenance. It was installed with
  `--min-release-age-exclude` for that package alone; the `cooldownOverrides` entry cites #33 and
  is removed after 1 January 2027.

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
its register, even when its project is unchanged. Then, when its lockfile or `package.json`
changed, `scripts/lockfile-diff.mjs` compares the lockfile with the base and with
`package.json`, and `scripts/dependency-gate.mjs` checks every new direct dependency in
`package.json` against its register entry, and every added or changed version against the
cooldown and the hash the registry publishes. The job fails on the worse of the two passes. When
it stops before it has a report, the comment says that the review could not run and links to the
job log.

Besides the register and the cooldown, the job fails on the following, and no override covers
these:

- a package whose address is not the npm registry's tarball of exactly that name and
  version, or that has no integrity hash. Only a package inside the tarball of another one,
  which lists it in `bundleDependencies`, may be without both;
- another address, hash or `bundleDependencies` for a version that was already there, or a
  hash or `bundleDependencies` of a new version that differs from what the registry
  publishes;
- a link to anything but a directory of the project that the lockfile describes, or a
  package with a lockfile of its own;
- a third npm lockfile, or an `npm-shrinkwrap.json`, anywhere in the repository;
- a `package.json`, lockfile, register or `lockfile-review.json` that is not a regular file
  in git, but a symbolic link for example;
- dependencies in a `package.json` that differ from the copy of them in the lockfile.

New install scripts, new aliases (a package under another name), new links, downgrades and
licences off the allow-list are listed for the reviewer and do not fail the check.

Known limits: the job runs the pull request's own copy of the gate, so a pull request can weaken
it by editing it; the diff shows that. The job reviews exactly two lockfiles, `.` and `api/`,
and fails on a third.

## The bundle check

`npm run check-bundle` runs after the build and fails when `dist/` contains
`operaton.open-regels.nl`, `localhost:8081` or `demo:demo`: no Operaton address or login reaches
the browser. Operaton is called from `api/` only.

## Feedback, acc only

The test band's feedback form creates a work item in the GitLab project `showcases/pa`. Two
dependencies came with it, each in its register: `altcha` 3.7.0 (front end, the proof-of-work
widget, loaded from the feedback chunk only, so the stable build does not contain it; it brings
`hash-wasm` as a transitive dependency) and `altcha-lib` 2.10.0 (API, verifies the signed
challenge). The API calls GitLab (`GITLAB_BASE_URL`, default `https://git.open-regels.nl`) with a
project access token, Reporter role and scope `api`, kept in the app setting `GITLAB_TOKEN`; it
never reaches the browser. `npm run check-bundle` fails when `dist/` contains
`git.open-regels.nl` or `GITLAB_`, and, in a build without `VITE_FEEDBACK=aan`, `Feedback geven`,
`/feedback` or `altcha`. The operations answer 404 unless `PA_OMGEVING` is `acc` or `lokaal`. The
CSP is unchanged: the widget and its worker load from `'self'`, and previews of screenshots use
`data:` URLs. The API logs status codes and error names only, never a name, address or
description.

## Release SBOM

CycloneDX, production dependencies only, read from the lockfile without installing, one per
project: `docs/sbom/pa-<version>.cdx.json` (CalVer, `YYYY.MM.patch`) and
`api/docs/sbom/pa-api-<version>.cdx.json` (the API contract version). `npm run sbom` writes both
and `npm run sbom:check` checks them. They are committed at the release (Task 40). Both
documents are also uploaded as a workflow artifact, kept at most 90 days; the committed copy is
the durable one.

The workflow pins Node 24.22.3, which bundles the same npm as `.nvmrc`. A different npm can
write a different document from the same lockfile, so when Renovate moves the Node pin in
`sbom.yml`, move `.nvmrc` with it.

## Deploy workflows

`azure-pa-acc.yml` deploys `acc` to the `pa-acc` Static Web App (acc.pa.open-regels.nl) and
`azure-pa-stable.yml` deploys `main`, the stable release, to `pa-stable` (pa.open-regels.nl). Both run on
pushes and on pull requests (previews). Each builds from the lockfile (`npm ci`, front end on the
Node in `.nvmrc`, API on Node 22), runs lint, typecheck, `npm test`, the DMN tests and the
walkthroughs against a throwaway Operaton (see "The test engine in CI"), the build, `check-bundle`,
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
