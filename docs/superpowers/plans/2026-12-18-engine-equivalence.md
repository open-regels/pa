# Both engines agree: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** CI validates the DMN with the Linked Data Explorer, and blocks a deploy when Operaton and edge-rule-engine give different outcomes for the same model.

**Architecture:** Part 1 adds the `lde-backend` image as a second service container in both deploy workflows. Part 2 puts the comparison in the helper every DMN test already uses, so each case runs on both engines without asking for it, and adds 300 generated cases.

**Tech Stack:** GitHub Actions service containers, Vitest (`api/`, ES modules, JavaScript), Operaton 2.1.5, `@open-regels/edge-rule-engine` 0.2.x.

**Spec:** `docs/superpowers/specs/2026-12-18-engine-equivalence-design.md`

## Changed from the spec while planning

1. **The order is reversed.** The LDE in CI goes first: it needs no new package.
2. **The engine comes from npm, not from the GitHub release file.** Trying the release file on a copy of the lockfile made both required checks fail: `lockfile-diff.mjs` blocks any origin but npm, and `dependency-gate.mjs` stops because npm answers 404. A third script, the quarterly review, has the same limit. The alternative is an exception for `open-regels` releases in those three scripts, which are shared with the sibling repositories. **The owner chose npm and published `@open-regels/edge-rule-engine` 0.2.0 on 18 December 2026.**

## Global Constraints

- Ask the owner before every commit, showing subject and body. No Claude attribution. Never bypass a hook.
- The builder pushes the branch and opens the pull request; the owner merges.
- Never start, stop or restart the owner's dev server, Operaton or LDE. Never run `npm ci`.
- Never force a version past the 14-day release cooldown in `.npmrc`. One exception, by the owner on 18 December 2026: `@open-regels/edge-rule-engine` 0.2.0, our own package, as Task 3 describes. `.npmrc` and `lockfile-review.json` do not change, and every other package keeps the 14 days.
- The DMN, the API's behaviour, the contract and the screens do not change.
- `@open-regels/edge-rule-engine` is a dev dependency of `api/` only; nothing in `api/src/` or `src/` imports it.
- Operaton in CI stays `operaton/operaton:2.1.5@sha256:ed5d68637e2024dee93c3de19472d3ba4e835073c7c8d66f2bd3f36c15616892`.
- LDE image: `ghcr.io/open-regels/lde-backend:2026.12.6@sha256:adec8c1def0732bbb5474967f9ff451a3c6942da536c85888f6515639aadbcd3`.
- DMN tests talk to a local engine only and never deploy under the key `pa_prognose_2026`.
- Error messages of the helper carry no request data, except the fictional values a difference names.

## Review Focus

- **The LDE container starts but is not ready:** the job waits at most two minutes, then fails with a clear message. Validation is never skipped. (Task 1)
- **A test evaluates a key whose model was never recorded:** it fails; it does not pass uncompared. (Task 3)
- **Operaton gives an error:** edge-rule-engine must give the same status; a result there is a difference. (Task 3)
- **A missing value against `null`:** they are different, because missing is never zero. (Task 3)
- **Operaton is upgraded but edge-rule-engine is not:** the run names the version mismatch. (Task 4)

## Files

| File                                                        | Task | Responsibility                                      |
| ----------------------------------------------------------- | ---- | --------------------------------------------------- |
| `.github/workflows/azure-pa-acc.yml`, `azure-pa-stable.yml` | 1    | The LDE service, the wait and the validation step   |
| `SECURITY-PIPELINE.md`, `renovate.json`                     | 1, 3 | Pins and how they move                              |
| `CLAUDE.md`, `dmn/README.md`, `docs/runbook.md`             | 1, 4 | The rules and commands as they are after this job   |
| `api/test/dmn/deploy-model.js`, `wegwerp.js`                | 1    | Comments and one message only                       |
| `api/test/dmn/vergelijk.js` (new)                           | 3    | Evaluates on edge-rule-engine, finds the difference |
| `api/test/vergelijk.test.js` (new)                          | 3    | Tests of `vergelijk.js`, without Operaton           |
| `api/test/dmn/engine.js`, `engine.test.js`                  | 3    | Every `evaluate` is compared                        |
| `api/test/dmn/replay.test.js`                               | 3    | The replay on the current model is compared         |
| `api/test/dmn/willekeurig.js` (new)                         | 4    | The generator of fictional inputs                   |
| `api/test/dmn/vergelijking.test.js` (new)                   | 4    | The 300 cases and the version check                 |

---

## Part 1: the LDE in CI

Branch `ci/lde-validation` from `acc`, after #31 is merged. Its first commit holds the spec and this plan.

### Task 1: Validate the DMN in both deploy workflows

**Files:** the Task 1 rows above.

**Interfaces:**

- Consumes: `npm run validate:dmn`, which posts to `${LDE_BASE_URL:-http://localhost:3001/v1}/dmns/validate` and exits 1 on an invalid model, 2 when the LDE cannot be reached.
- Produces: the service `lde` on `127.0.0.1:3001` in both jobs.

- [x] **Step 1: Add the service** next to `operaton` in both workflows, with a comment in the style of the one above it:

```yaml
lde:
  image: ghcr.io/open-regels/lde-backend:2026.12.6@sha256:adec8c1def0732bbb5474967f9ff451a3c6942da536c85888f6515639aadbcd3
  ports:
    - 127.0.0.1:3001:8080
  env:
    DEPLOYMENT_ENV: dev
    NODE_ENV: ''
    TRIPLYDB_ENDPOINT: https://triplydb.invalid/sparql
    TRIPLYDB_BASE_URL: https://api.triplydb.invalid
```

These are the settings of the LDE's own CI (`backend-env.json`) that validation can touch; the `.invalid` addresses keep the container from calling TriplyDB. It gets no Keycloak, Postgres or Operaton: at start-up the backend only runs its migrations, which the LDE's own CI also runs without a database.

**Deviation, found by the first run of #32:** the backend stops at start-up without `OPERATON_BASE_URL`, although validation never calls it. It gets `https://operaton.invalid/engine-rest`.

- [x] **Step 2: Add two steps** to both workflows, directly after `Wait for the test engine`:
  - `Wait for the Linked Data Explorer`: the same loop as the engine's, on `http://localhost:3001/v1/health/ready`, with a deadline of 120 seconds, `timeout-minutes: 3`, and the message `::error::The Linked Data Explorer did not answer at http://localhost:3001/v1 within two minutes`.
  - `Validate the DMN`: `run: npm run validate:dmn`.

- [x] **Step 3: Record the pin.**
  - `SECURITY-PIPELINE.md`: a row `LDE backend image (×2)` under "Pinned", manual; a bullet in "The test engine in CI" on what the container is for and that it holds no secrets; the validation in "Order".
  - `renovate.json`: a rule as the one for `operaton/operaton`, for `ghcr.io/open-regels/lde-backend`, because the pin follows the LDE's releases by hand.

- [x] **Step 4: Remove the exception.**
  - `CLAUDE.md`, the DMN bullet: replace "The one exception: …" up to the end of the bullet with "CI validates `dmn/` with the LDE's published image before it deploys to the job's own throwaway Operaton container (`deploy:dmn:test`)."
  - Correct the same statement in the comment above `Deploy the DMN to the test engine` in both workflows, the head of `deploy-model.js`, the message in `wegwerp.js` ("without validating it"), and wherever `dmn/README.md` and `docs/runbook.md` repeat it.

- [x] **Step 5: Check locally.** Run in parallel: `npm run check-format`, `npm run lint`, `npm run test:api`, `npm run validate:dmn`, `npm run check-supply-chain`. Expected: each exits 0.

- [x] **Step 6: Commit** after the owner's yes: `ci: validate the DMN with the Linked Data Explorer before the test deployment`.

- [x] **Step 7: Push, open the pull request, read the run.** Expected in `Build and deploy ACC`: `OK …/pa_prognose_2026.dmn` and `0 errors` in the new step. If the container does not start, stop and tell the owner. The spec's fallback is the LDE's stack action, as the TTL App uses it.

---

## Part 2: the comparison

Branch `test/engine-equivalence` from `acc`, after #32 is merged.

### Task 2: edge-rule-engine on npm (in `open-regels/edge-rule-engine`)

**Files:** there: `package.json`, `README.md`, `CHANGELOG.md`, `docs/plan.md` (decision 1).

**Done by the owner, 18 December 2026:** `@open-regels/edge-rule-engine` 0.2.0, with provenance, published at 19:15 UTC. Nothing is left to do in this task. It is 14 days old on 1 January 2027; the exception in Task 3 makes waiting for that unnecessary.

**Interfaces:** Produces the npm package `@open-regels/edge-rule-engine`.

### Task 3: Compare every DMN test case

**Files:** the Task 3 rows above, and `api/package.json`, `api/package-lock.json`, `api/dependency-register.json`.

**Interfaces:**

- Consumes from `@open-regels/edge-rule-engine`: `parseDmn(xml)`, `evaluateRest(model, key, variables)` (the response body of Operaton's REST API) and `RestError` with `status`.
- Produces, in `api/test/dmn/vergelijk.js`:
  - `onthoud(xml: string): void`: parses the model and records it for each of its decision keys; a later model replaces an earlier one.
  - `vergelijkUitkomst(key: string, variables: object, uit: object): void`: `uit` is Operaton's outputs by name; throws on a difference.
  - `vergelijkFout(key: string, variables: object, status: number): void`: throws unless edge-rule-engine gives a `RestError` with that status.
  - `isOnthouden(key: string): boolean`: whether a model was recorded for the key, for Step 6. Added while building.
  - `eersteVerschil(a: unknown, b: unknown): { pad: string, operaton: unknown, edge: unknown } | null`: the first difference; list items by index.

- [x] **Step 1: Install, with the cooldown exception.** Open an issue in `open-regels/pa` for the exception, after the owner's yes; the gate requires an open one. In `api/`: `npm install --save-dev @open-regels/edge-rule-engine@0.2.0 --min-release-age-exclude=@open-regels/edge-rule-engine`. Add to `cooldownOverrides` in `api/dependency-register.json`: the package, version 0.2.0, the reason (our own package, built by GitHub Actions with provenance) and the issue's number. **Done:** the issue is #33. The entry stops having any effect once the version is 14 days old: remove it then and close the issue. Read the changelog from 0.1.0 to the installed version first: the spec's measurements were made with 0.1.0. Add its entry to `api/dependency-register.json` in the form of the others, with evidence gathered that day, and a line on it in `SECURITY-PIPELINE.md`. The five packages it brings in (`@bpmn-io/lezer-feel`, `@lezer/common`, `@lezer/highlight`, `@lezer/lr`, `min-dash`) are MIT and have no install scripts; report them to the owner.

- [x] **Step 2: Write the failing tests** in `api/test/vergelijk.test.js`. Inputs: `alsVariabelen(invoerUitSpoor(spoor.invoer))` of `dmn/traces/bram.json`; result: `fixtures/uitkomst-bram.json`; key `pa_prognose_2026`.

```js
test('the stored result of Bram is equal on edge-rule-engine', () => {
  onthoud(xml);
  expect(() => vergelijkUitkomst(KEY, variabelen, { [KEY]: uitkomst })).not.toThrow();
});

test('a model with another Zvw rate is a difference, named by its path and both values', () => {
  const anders = xml.replace(ZVW_TARIEF, (m) => m.replace('4.85', '5'));
  expect(anders).not.toBe(xml);
  onthoud(anders);
  expect(() => vergelijkUitkomst(KEY, variabelen, { [KEY]: uitkomst })).toThrow(
    /pa_prognose_2026\.\S+: Operaton .+, edge-rule-engine .+/
  );
});

test('a key whose model was not deployed here fails', () => {
  expect(() => vergelijkUitkomst('onbekend', {}, {})).toThrow(/no model recorded for onbekend/);
});

test('a result where Operaton gives an error is a difference', () => {
  onthoud(xml);
  expect(() => vergelijkFout(KEY, variabelen, 500)).toThrow(
    /Operaton 500, edge-rule-engine a result/
  );
});

test.each([
  [{ a: null }, {}, 'a'],
  [{ a: 0 }, { a: null }, 'a'],
  [{ a: [1, 2] }, { a: [1] }, 'a[1]'],
  [{ a: { b: 1 } }, { a: { b: 1.01 } }, 'a.b'],
])('eersteVerschil(%j, %j) is at %s', (a, b, pad) => {
  expect(eersteVerschil(a, b).pad).toBe(pad);
});

test('equal values have no difference, whatever the order of their fields', () => {
  expect(eersteVerschil({ a: 1, b: [null] }, { b: [null], a: 1 })).toBeNull();
});
```

`ZVW_TARIEF` is a regular expression for the one parameter line with code `zvwTarief`. Also test that a decision that fails on both engines with the same status passes `vergelijkFout`, with a three-line model whose expression is a FEEL syntax error (status 500).

- [x] **Step 3: See them fail.** In `api/`: `npx vitest run test/vergelijk.test.js`. Expected: FAIL, `vergelijk.js` does not exist.

- [x] **Step 4: Implement `api/test/dmn/vergelijk.js`** with the four functions. Read each output's `value` from `evaluateRest(…)[0]`. A path is written as `pa_prognose_2026.F06.nominaal`.

- [x] **Step 5: See them pass.** Same command. Expected: PASS.

- [x] **Step 6: Compare in the helper.** In `engine.js`:
  - `deploy` calls `onthoud(xml)` for each file once the deployment has succeeded.
  - `evaluate` sends `variables` as JSON, and passes the `variables` object of that request body, parsed again, to the comparison. Those are REST variables (`{ type, value }`), as `evaluateRest` needs them, not the plain values `evaluate` receives.
  - After a valid answer it calls `vergelijkUitkomst`. After an error answer it calls `vergelijkFout` when the key is recorded, then throws the error it already threw.
  - In `engine.test.js`, `requests have a timeout and refuse redirects` evaluates a key that was never deployed: let it ignore the rejection (`.catch(() => {})`) and keep its assertions.

- [x] **Step 7: Compare the replay.** In `replay.test.js`, `evalueerVersie` calls `vergelijkUitkomst(TEST_ENTRY, variabelen, { [BESLISSING]: uitkomst })` when `definitieId` is `huidig.definitieId`. Older definitions hold another model and are left out.

- [x] **Step 8: Run the DMN tests.** `npm run test:dmn`. Expected: all pass (132 before this task). Then change `4.85` to `5` inside `onthoud` by hand: expect failures that name the Zvw amounts. Undo it.

- [x] **Step 9: Run the other checks in parallel:** `npm run test:api`, `npm run lint`, `npm run check-format`, and both gates on the lockfile, as `zizmor.yml` runs them. Expected: each exits 0.

- [x] **Step 10: Commit** after the owner's yes: `test(dmn): compare every DMN test case with edge-rule-engine`.

### Task 4: 300 generated cases

**Files:** the Task 4 rows above, `docs/roadmap.md`.

**Interfaces:**

- Consumes: `deploy`, `evaluate` (Task 3), `testModel`, `TEST_ENTRY`, `uitkomst` (`invoer.js`), `OPERATON_REFERENCE_VERSION` (`@open-regels/edge-rule-engine`).
- Produces, in `api/test/dmn/willekeurig.js`: `generator(seed: number): () => number` (mulberry32, values in [0, 1)) and `willekeurigeInvoer(random): { persoon, bronnen, aanslag, context }`, with the fields of `toInvoer`.

- [x] **Step 1: Write the failing test** in `api/test/dmn/vergelijking.test.js`:

```js
const AANTAL = 300;
const ZAAD = 2026;

test('Operaton is the version edge-rule-engine is made for', async () => {
  expect((await engineVersie()).version).toBe(OPERATON_REFERENCE_VERSION);
});

test('the same seed gives the same cases', () => {
  expect(gevallen(ZAAD, 5)).toEqual(gevallen(ZAAD, 5));
});

test(`${AANTAL} generated cases give the same outcome on both engines`, async () => {
  const statussen = []; // filled four cases at a time; a difference names the case number
  // …
  const berekend = statussen.filter((s) => s !== 'NIET_BEREKENBAAR').length;
  expect(berekend).toBeGreaterThanOrEqual(AANTAL * 0.6);
  expect(berekend).toBeLessThan(AANTAL);
}, 120_000);
```

`gevallen(zaad, aantal)` is a local function over the generator. `engineVersie()` is a new export of `engine.js` that reads `/version`. A failure message starts with `case <n> of seed 2026: `.

- [x] **Step 2: See it fail.** In `api/`: `npx vitest run --config vitest.dmn.config.js test/dmn/vergelijking.test.js`. Expected: FAIL, `willekeurig.js` does not exist.

- [x] **Step 3: Implement the generator** with these choices, so the amounts are reached:

| Field                              | Values                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Birth year; AOW start              | 1940 to 1959, so on both sides of 1946; 66 years later, in 1 of 10 cases during 2026                     |
| Sources                            | 1 to 5: first an AOW, then PENSIOEN (twice as often), LOON or LIJFRENTE                                  |
| Received                           | AOW up to 14,000; others up to 8,000, 40,000 or 120,000; whole euros or cents; 1 in 12 is 0              |
| Expected                           | up to 60% of the amount received                                                                         |
| Withheld LH; Zvw                   | 0, 8, 20, 37 or 50% of the amount; 4.85% of the amount; in cents                                         |
| `lhkStatus`; `herkomst`            | JA, NEE (twice as often) or ONBEKEND; half of the LIJFRENTE sources are `BURGER`, all others `BRON`      |
| Duplicates                         | in 1 of 10 cases one source is delivered twice with the same payer and type, and 90% of the amount (F09) |
| Box 2, box 3, deductions           | mostly 0, otherwise up to 20,000, 5,000 and 10,000                                                       |
| Provisional assessment             | 1 in 10 `null`, otherwise 0 or up to 8,000                                                               |
| Partner, single norm, list ready   | true or false                                                                                            |
| Source kept in scenario B          | in 1 of 4 cases one of the sources, otherwise `null`                                                     |
| Incomplete                         | in 1 of 10 cases one required value (a withheld LH, a birth date or a residence) is `null`               |
| Special payments; expected LH, Zvw | up to 10% of the amount received; the same percentages of the amount expected                            |
| Period of a source                 | always from 1 January 2026, without an end date                                                          |

**Deviation, from the review of #34:** the minimum share of calculated cases is 60%, not 80%. Two of the choices above each make about 1 in 10 cases not calculable, so 81% is expected; 80% would block a correct change of the model.

- [x] **Step 4: See it pass.** Same command. Expected: PASS, in about 15 seconds on the local engine (measured for a comparable sample: 13 seconds).

- [x] **Step 5: Update the documents.**
  - `dmn/README.md`, "Validation and tests": every case on both engines, the generated cases with their seed, and what to do on a difference: stop, do not add an exception, ask the owner.
  - `docs/runbook.md` and the command table in `CLAUDE.md`: `npm run test:dmn` compares with edge-rule-engine.
  - `docs/roadmap.md`: the state of job 1 becomes "Done".

- [x] **Step 6: Run the full checks**, in parallel where they do not share an engine: `lint`, `typecheck`, `check-format`, `lint:contract`, `test`, `test:api`, `build` and `check-bundle`; then `test:dmn`, then `test:e2e`. Expected: each exits 0, and `edge-rule-engine` does not occur in `dist/`.

- [x] **Step 7: Commit** after the owner's yes: `test(dmn): compare 300 generated cases on both engines`.

### Task 5: Show that a difference blocks the deploy

- [x] **Step 1: Push and open the pull request.** Expected: the DMN tests pass in `Build and deploy ACC`.
- [x] **Step 2: Commit a deliberate difference** after the owner's yes: the model given to `onthoud` has a Zvw rate of 5 instead of 4.85. Push. (Changed in `deploy`, not inside `onthoud`: there the API tests in the pre-push hook would already refuse the push.)
- [x] **Step 3: Read the run.** Expected: `Run the DMN tests` fails and names a Zvw amount with both values; the steps after it, the deploy included, are skipped. Put the link in the pull request.
- [x] **Step 4: Revert it** with `git revert` after the owner's yes, and push. Expected: the run is green, and the branch differs from Step 1 by nothing (`git diff <Step 1 head>` is empty).
