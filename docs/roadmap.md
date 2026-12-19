# PA roadmap: from MVP to full product

Proposed on 15 December 2026 as a Claude Doc and moved here on 18 December 2026 (decision 8). This
file is the roadmap from now on; it changes at each gate. The text below is the proposal's, apart
from this introduction, "Phase 0: order of work" and the state of the open decisions.

## Summary

Grow PA in five phases, each adding one capability behind the same citizen journey, and gate each phase on a user test and an engine-equivalence check. The journey (situation, data, check, forecast, explanation, scenarios, next step) stays fixed; what changes underneath is where data comes from and where the rules run.

Three structural choices make that possible:

1. **One data vocabulary.** Every source, whether DigiD with base registries, a vault, a wallet or an uploaded document, delivers the same D-coded facts (D01 to D24) with provenance: source, assurance level and peildatum. The status (BEREKEND, INDICATIEF, NIET_BEREKENBAAR) follows from that provenance, never from the channel.
2. **One DMN, several engines, proven equal.** Operaton stays the reference. edge-rule-engine runs the same published model in `api/`, a browser, a vault or the PRA app, and CI proves both give the same outcome on every DMN change.
3. **Two channels, one product.** A government-hosted channel that keeps Logius's rules (server-side decisions, fit for MijnOverheid) and a citizen-held channel (wallet, vault, phone) where rules run on the device. Both share copy, DMN and tests.

The proposal asks for eight decisions; they are listed at the end, with those taken so far.

## Starting point

PA already covers one cell of the matrix end to end, and the PRA demo covers a second; the roadmap builds from both rather than starting over.

| Asset                                           | What it proves                                                                                                                                               | What it lacks                                                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| PA baseline (release 2026.12.0, acc and stable) | The full eight-screen journey for Bram and three status scenarios, server-side DMN on Operaton, readable trace, B1 copy, WCAG checks, feedback button on acc | Real data: every source is mocked, login is mocked, parameter set 2026.2 is unconfirmed, so every result is at most INDICATIEF |
| `pa_prognose_2026.dmn`                          | F01 to F12 as 18 decisions, published as Linked Data and in Operaton                                                                                         | Typed inputs (no itemDefinitions tagged with D-codes); D13 and D20 are accepted but unused                                     |
| edge-rule-engine 0.2.0                          | Same outcome as Operaton 2.1.5 on 129 recorded fixtures and 3,000 random PA cases; CSP-safe, 61 kB                                                           | Use in PA itself: since 18 December 2026 it runs in PA's CI only, compared with Operaton in every DMN test                     |
| PRA app (demo)                                  | The Bram forecast on a phone, DMN fetched via CPRMV, data never leaves the device, same result as PA                                                         | Test CI, store distribution, a real wallet or vault behind "My Data"                                                           |

One gap cuts across all of them: three repositories hold hand-copied DMN copies pinned to different PA commits. From the kickoff of this roadmap the public Operaton runs 2.1.5, the version both engines are tested against.

## Framework: sources × engines behind one journey

Treat the product as a matrix: each data route and each place the rules run is a capability that plugs into the same journey, and every combination must give the same outcome for the same facts.

**Data routes** (rows) all feed one adapter layer that emits D-coded facts with provenance.

**Rule execution** (columns) all run the same published DMN version, fetched by its CPRMV or Operaton key.

| Data route ↓ / where rules run →                                                            | Operaton (server)   | edge engine in `api/` | edge engine on the citizen's device (browser, vault, PRA app) |
| ------------------------------------------------------------------------------------------- | ------------------- | --------------------- | ------------------------------------------------------------- |
| Mock sources (today)                                                                        | Built (PA baseline) | Phase 0               | Built in PRA demo                                             |
| Upload of authentic documents                                                               | Phase 1             | Phase 1               | Phase 2                                                       |
| DigiD and base registries (via MijnOverheid, Belastingdienst, BRP, UWV, SVB, pension funds) | Phase 4 pilot       | Phase 4 pilot         | Not allowed in the hosted channel                             |
| Personal data vault                                                                         | Phase 3             | Phase 3               | Phase 3                                                       |
| Digital wallet (PRA, EUDI / NL wallet)                                                      | Phase 3             | Phase 3               | Phase 3                                                       |
| Combination of the above                                                                    | Phase 3             | Phase 3               | Phase 3                                                       |

### Guiding principles

1. **The journey is the constant.** Screens 1 to 8 stay; screen 2 ("Deze inkomsten hebben we gevonden") grows into "where does your data come from", with consent per source. A citizen never needs to know about engines to finish.
2. **Provenance drives the status.** Each fact carries source, assurance level (for example eIDAS high for a registry or a signed credential, low for self-declared), peildatum and consent reference. The DMN, not the front end, decides what that means for BEREKEND or INDICATIEF.
3. **Missing is never zero.** Already a rule of the design; it now also covers a source the citizen declines.
4. **Equal engines or no release.** A DMN change ships only when Operaton and edge-rule-engine agree on the recorded cases and a random sample; the three repositories take the model from one published version, not by hand.
5. **Data stays as close to the citizen as the channel allows.** The hosted channel keeps Logius's conditions (decisions server-side, no personal data in URLs or storage). The citizen-held channel runs rules on the device and sends nothing.
6. **Every phase is a test.** A phase starts from a hypothesis about citizens and ends with evidence: a usability round, a comprehension check of the explanation, and the equivalence suite.
7. **Explainability travels with the result.** Every outcome carries the trace (inputs with source, rule and parameter versions, peildatum) and gains a calculation id, whatever route or engine produced it.

## Roadmap: five phases, five gates

Each phase adds one capability to the matrix, ends with a gate, and keeps the previous capabilities working. The periods are indicative and get fixed only after the decisions at the end.

| Phase                                    | Indicative period   | Adds                                                                                                                                                                                                                                                                                                                                                                                         | Citizen hypothesis tested                                                                                    | Gate (exit criteria)                                                                                                                |
| ---------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 0. Consolidate                           | Q1 2027: Jan        | One DMN publication that PA, edge-rule-engine and PRA fetch by version; edge-rule-engine as regression oracle in PA's CI; typed DMN inputs tagged with D-codes; provenance fields and a calculation id in the contract; first usability round with AOW pensioners on acc                                                                                                                     | The baseline journey is understandable to the target group, not only to tax experts                          | G0: equivalence suite green in CI; baseline metrics measured (task success, time, comprehension of the forecast)                    |
| 1. Your own documents                    | Q1 2027: Feb to Mar | Upload of authentic documents (jaaropgaaf, pension and AOW specifications); extraction in `api/`, each value confirmed by the citizen; source choice on screen 2                                                                                                                                                                                                                             | Citizens can finish with their own documents in under 15 minutes and understand why the result is INDICATIEF | G1: same outcome from upload and from mocks for the four personas; target task success reached; no personal data in logs or storage |
| 2. Where the rules run                   | Q2 2027: Apr        | A citizen-held web mode that runs edge-rule-engine in the browser, separate from the hosted channel; PRA aligned as PA's mobile channel (test CI, shared fixtures)                                                                                                                                                                                                                           | Showing "calculated on your own device" raises trust and does not confuse                                    | G2: three engines equal; mode understood in tests; performance on low-end phones acceptable                                         |
| 3. Wallet and vault                      | Q2 2027: May to Jun | Facts from a wallet (PRA demo wallet and EUDI test credentials; the NL wallet when issuers exist) and from a personal data vault; result and trace stored back in the vault; combined sources with conflicts shown per field                                                                                                                                                                 | Citizens can grant and refuse consent per source and still get a useful, honest result                       | G3: consent flows pass a usability round; each combination keeps its provenance; status follows assurance level                     |
| Pilot preconditions and codebase patches | Q3 and Q4 2027      | Agreements with source holders and Logius on access to DigiD and base registries in a pilot setting; the parameter set for the pilot's tax year (2028), certified by the fiscal owner; DPIA, accessibility audit, B1 review; pilot participants recruited; patches to PA, edge-rule-engine and PRA from the findings of phases 0 to 3; hosted channel prepared for the MijnOverheid codebase | None; this slot removes the blockers for phase 4                                                             | Go for the pilot: every precondition signed off, or the pilot scope cut to what is                                                  |
| 4. Pilot with real sources               | Q1 and Q2 2028      | DigiD and base registries through the agreed routes; certified parameters, so BEREKEND becomes reachable; a second service on the same pattern                                                                                                                                                                                                                                               | A real citizen trusts and acts on the forecast (for example requests a provisional assessment)               | G4: go or no-go for a product with an owner, budget and support model                                                               |

Phase 0 is the current step; each later phase starts only after the gate above it passes.

### Phase 0: order of work

Phase 0 is five jobs, each with its own spec and plan in `docs/superpowers/`:

| Job | What                                                                                                                                                  | State       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1   | The Linked Data Explorer validates the DMN in CI; then the equivalence check: edge-rule-engine gives the same outcome as Operaton on every DMN change | Done        |
| 2   | PA follows the published versions of its rules: the latest by default, an earlier one to look back                                                    | In progress |
| 3   | Typed DMN inputs, tagged with D-codes                                                                                                                 | Not started |
| 4   | Provenance in the contract: assurance level and consent reference (source, peildatum and the calculation id are already there)                        | Not started |
| 5   | First usability round with AOW pensioners on acc; runs alongside, the owner arranges the participants                                                 | Not started |

Found at the start (18 December 2026): the DMN copies in the three repositories are identical, and
those in edge-rule-engine and PRA are test fixtures. Operaton numbers versions per engine, so job 2
needs a version number of its own.

Job 2 was narrowed by the owner on 19 December 2026 to PA itself. PRA is an example to learn from;
how it and edge-rule-engine fetch the model follows later. Design:
`docs/superpowers/specs/2026-12-19-published-versions-design.md`. Built: the version list in the TTL
App, both versions published on 19 December 2026, and PA that follows them, with the comparison on
screen 6c. The job is done when that is on `acc` and, with a release, on the stable site.

## User testing

Run one fixed test cycle per phase, with the same core measures each time, so progress between phases is comparable.

**Who.** The design's target group: domestic AOW pensioners with several income sources, including people with low digital skills, low literacy and assistive technology. Add intermediaries (family helpers, Belastingservice-type volunteers) from phase 1, because many in this group get help. Keep the tax experts on acc as an expert panel for correctness.

**Cycle per phase.**

1. Write an experiment card: hypothesis, what we build, how we test, what result changes the plan.
2. Expert review: fiscal correctness, B1 copy, accessibility (axe plus a manual check).
3. Moderated sessions with 5 to 8 participants on acc, think-aloud, with personas or their own (anonymised) documents from phase 1.
4. Unmoderated follow-up via the feedback button and a short questionnaire.
5. Synthesis into the runbook and the next phase's spec; findings that change a rule go to the DMN backlog, not into the front end.

**Core measures.**

| Measure           | How                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------- |
| Task success      | Reached screen 8 with a correct understanding of the outcome                                             |
| Time on task      | From start to forecast                                                                                   |
| Comprehension     | Participant explains in their own words what they will pay or get back, and why the status is what it is |
| Trust and consent | Short questionnaire per source: do you know what was shared, with whom, and can you undo it              |
| Ease              | A standard short scale (UMUX-Lite or SUS), the same each round                                           |
| Accessibility     | Issues found with assistive technology, by WCAG criterion                                                |

**Topics per phase.** Phase 0: baseline journey. Phase 1: upload and confirm. Phase 2: whether "on your device" matters to people. Phase 3: wallet onboarding, consent per source, conflicting values. Phase 4: real data and acting on the result.

## Planning artifacts, runbook and governance

Keep the working method that built the baseline and add three layers above it: this roadmap, decision records and a cross-repository protocol for the DMN.

| Level        | Artifact                                                                                                               | Where                                  | Updated                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------- |
| Product      | This roadmap with the capability matrix and gates                                                                      | `docs/roadmap.md` in `open-regels/pa`  | At each gate                                       |
| Architecture | Decision records (one per choice: channel split, engine placement, source adapters, provenance model, wallet protocol) | `docs/decisions/` in `open-regels/pa`  | When a decision is made                            |
| Phase        | One spec and plan pair per phase, as with the baseline and feedback work                                               | `docs/superpowers/specs` and `plans`   | Ticked step by step in the same commit as the work |
| Iteration    | Runbook iteration log, release log, experiment cards and test findings                                                 | `docs/runbook.md` and `docs/research/` | Per iteration and per test round                   |
| Rules        | DMN change protocol across PA, edge-rule-engine and PRA                                                                | `dmn/README.md`                        | Per DMN version                                    |

### Runbook structure

Extend the existing `docs/runbook.md` rather than starting a new one:

1. **Iteration loop** (exists): spec, plan, build on a branch, PR to `acc`, test, release, promote to `main`.
2. **Definition of done** per increment: contract first, zod, axe, B1 copy, no business logic in `src/`, equivalence suite green, trace complete, privacy check.
3. **DMN release**: validate in the Linked Data Explorer, record fixtures on Operaton 2.1.5, publish version, run edge-rule-engine's PA cases and random oracle, bump pins in edge-rule-engine and PRA, deploy to Operaton.
4. **Adding a data source**: adapter maps to D-codes, sets provenance and assurance, consent text in B1, mock and contract tests, persona parity test.
5. **Adding an engine placement**: equivalence on fixtures and random cases, CSP check, size and speed budget, what the citizen is told.
6. **User test round**: recruit, consent and privacy for participants, script, measures, synthesis template.
7. **Release and gate review**: who decides, which evidence, what is recorded.

### Governance

The b4 wireframe already names the roles; make them concrete per gate: a product owner who decides on gates, a fiscal owner who certifies parameters and rules (needed for BEREKEND), a privacy officer for consent and the DPIA, and an accessibility reviewer. Logius, wallet issuers and source holders are external parties: only the owner contacts them.

## Risks and dependencies

| Risk or dependency                                                             | Effect                                                                                                                                                                                                                                             | Mitigation                                                                                                                          |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Logius databron condition 7.4.1 (decisions server-side) versus on-device rules | The citizen-held channel cannot run inside MijnOverheid                                                                                                                                                                                            | Keep two channels; the hosted channel stays compliant; record the split in a decision record and discuss with Logius before phase 2 |
| EUDI and NL wallet timing                                                      | The Dutch wallet still waits for national implementing legislation, expected for consultation towards the end of 2026; no launch date ([NL Digital Government](https://www.nldigitalgovernment.nl/overview/identity/id-wallet/), as of 5 Nov 2026) | Start phase 3 with the PRA wallet and EUDI test credentials; swap in the NL wallet when issuers exist                               |
| No issuer for income credentials                                               | Wallets will hold BRP data, not pension or AOW income                                                                                                                                                                                              | Combine routes: identity from the wallet, income from upload or registries; status reflects assurance                               |
| Parameter set 2026.2 not certified                                             | BEREKEND unreachable, every result INDICATIEF                                                                                                                                                                                                      | Name the fiscal owner in phase 0; certification is a Q2 pilot precondition                                                          |
| Public Operaton not yet on 2.1.5 at kickoff                                    | Engines could in principle disagree                                                                                                                                                                                                                | Upgrade is a condition for kickoff; the equivalence suite in phase 0 confirms it                                                    |
| Hand-copied DMN in three repositories                                          | Silent drift                                                                                                                                                                                                                                       | Publish once, fetch by version, check in CI (phase 0)                                                                               |
| Document upload quality                                                        | Wrong extraction yields a wrong forecast                                                                                                                                                                                                           | Citizen confirms every value; extraction never sets BEREKEND on its own                                                             |
| Tax year rollover                                                              | Rules and parameters for 2027 and 2028 needed; a pilot in H1 2028 forecasts tax year 2028                                                                                                                                                          | Parameter sets versioned per year from phase 0; the year is a DMN key, not code                                                     |
| Test participant privacy                                                       | Real documents from phase 1                                                                                                                                                                                                                        | Anonymised or synthetic documents, consent form, no storage beyond the session                                                      |

## Open decisions

Each decision below has a recommendation. Decisions 3, 5 and 8 were taken on 18 December 2026; the others are open.

1. **Two channels.** Accept a hosted, Logius-compliant channel next to a citizen-held channel with on-device rules? Recommended: yes, sharing journey, copy, DMN and tests.
2. **Order of data routes.** Recommended: upload first (phase 1), wallet and vault next (phase 3), registries last (phase 4), because upload needs no external party and teaches the most about confirming and provenance.
3. **Engine placement in the hosted channel.** Keep Operaton at runtime or evaluate in `api/` with edge-rule-engine? Recommended: keep Operaton as reference and run edge-rule-engine in CI first; revisit at G2. **Taken:** [record 0001](decisions/0001-operaton-at-runtime.md).
4. **Role of PRA.** PA's mobile channel (same product) or a separate showcase that reuses PA's DMN? Recommended: PA's mobile channel from phase 2, with PA's rules and CI.
5. **DMN source of truth.** Recommended: PA's repository publishes, Operaton and CPRMV serve, edge-rule-engine and PRA fetch by version. **Taken:** [record 0002](decisions/0002-dmn-source-of-truth.md).
6. **Test recruitment.** Who recruits AOW pensioners and intermediaries, and is there budget for incentives?
7. **Fiscal owner.** Who certifies parameter sets and rules, so BEREKEND becomes possible?
8. **Where the roadmap lives.** Recommended: this doc until the decisions are made, then `docs/roadmap.md` plus decision records in `open-regels/pa`, and a spec and plan pair for phase 0. **Taken:** [record 0003](decisions/0003-roadmap-in-the-repository.md).

## Sources

- PA status as built: project file `pa-live/STATUS.md` (15 Dec 2026)
- edge-rule-engine and PRA analysis: project file `analysis/edge-rule-engine-and-pra.md` (15 Dec 2026)
- [ID wallet, NL Digital Government](https://www.nldigitalgovernment.nl/overview/identity/id-wallet/) (page modified 5 Nov 2026)
