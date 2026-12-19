# Both engines agree: design for phase 0, job 1

Status: approved by the owner on 18 December 2026, with approach A. The plan
(`docs/superpowers/plans/2026-12-18-engine-equivalence.md`) changes two things, listed at its start:
the order of the pull requests, and where edge-rule-engine is installed from. Roadmap: `docs/roadmap.md`,
"Phase 0: order of work"; decision records 0001 and 0002.

## Why

Operaton computes the forecast; edge-rule-engine will later run the same model elsewhere (roadmap,
phase 2). That only works when both give the same outcome. It is also urgent for Operaton alone:
since API 1.5.1, PA uses a newly deployed model at once. A second, independent engine in CI is a
check on every change to the DMN before it gets that far.

## Goals

- Every change to `dmn/` is evaluated by both engines in CI. A difference blocks the deploy.
- The check runs locally with the same command, `npm run test:dmn`.
- CI validates the DMN with the Linked Data Explorer (LDE), as already happens locally.

## Not now

- edge-rule-engine at runtime (record 0001), or in the front end.
- Publishing the DMN by version, or removing the copies in the other repositories (job 2).
- Any change to the DMN, the API or a screen.

## Approaches

- **A. In PA's own DMN tests (chosen).** Every existing case runs on both engines. One test-only
  dependency.
- **B. edge-rule-engine's own comparison, run from PA's CI.** No dependency, but it needs a change
  there first, skips PA's cases, and is harder to run locally.

## Pull request 1: the comparison

- **Dependency.** `edge-rule-engine` 0.1.0 as a dev dependency of `api/`, from the GitHub release
  file that PRA also uses. The lockfile's checksum guards it, because the 14-day age check only
  covers packages from npm. It gets an entry in `api/dependency-register.json` and a line in
  `SECURITY-PIPELINE.md`.
- **Existing cases.** The helper all DMN tests use (`api/test/dmn/engine.js`) evaluates each case on
  edge-rule-engine too, on the XML it has just deployed, and fails when the results differ. The
  replay of stored traces, which uses the API's own client, gets the same comparison. No test has to
  ask for it, so new cases are covered as well.
- **Random cases.** A new test compares 300 generated cases, with a fixed seed so that a failure can
  be repeated. Most are complete, some miss a value. It also checks that most of them give a
  forecast, so the sample cannot become empty without anyone noticing.
- **What counts as equal.** The whole result of the entry decision, which holds the outcome of every
  rule. Where Operaton answers with an error, edge-rule-engine must give the same status.
- **On a difference** the test names the case, the rule and both values. The inputs are fictional.
  There is no list of accepted differences: a first one is a decision for the owner.
- **Proof that it works.** A test with a deliberately changed model on one side must fail the
  comparison.

PA makes its own random cases. Trying edge-rule-engine's generator showed why: 198 of its first 200
cases end in `NIET_BEREKENBAAR`, so the amounts of the entry decision are hardly compared.

## Pull request 2: the LDE in CI

- Both deploy workflows start the published image `ghcr.io/open-regels/lde-backend`, pinned by
  version and digest, next to the Operaton they already have, and run `npm run validate:dmn` before
  the model is deployed to the test engine.
- PA needs no Keycloak or Postgres for this. If the image turns out not to start without them, PA
  uses the LDE's own stack action, as the TTL App does.
- The exception in `CLAUDE.md` that lets CI deploy without validation is removed, with the matching
  comments in the workflows and in `deploy-model.js`.

## Measured on 18 December 2026

Against the local Operaton 2.1.5, with edge-rule-engine 0.1.0 and the current model:

| Cases                                      | Different | Time         |
| ------------------------------------------ | --------- | ------------ |
| PA's 5 stored traces                       | 0         | not measured |
| 200 of edge-rule-engine's generator        | 0         | 21 s         |
| 300 mostly complete, four at the same time | 0         | 13 s         |

## Done when

- `npm run test:dmn` compares every case, locally and in both deploy workflows.
- A DMN change on which the engines differ cannot be deployed by CI; shown once in a pull request
  with a deliberate difference, which is then reverted.
- CI validates the DMN with the LDE.

This is the first half of gate G0. The other half, the measurements of the usability round, is job 5.
