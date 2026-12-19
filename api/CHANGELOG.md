# Changelog

All notable changes to the PA API. Versions follow the policy in `README.md`.

## 1.6.0 (2026-12-19)

Additions only. PA follows the published versions of its rules.

- The forecast uses the version of the rules that is published as the current one, no longer the
  newest deployment on the rule engine. `spoor.regelversie` names it: `nummer`, `huidig`, and
  `fictief` for an example with made-up rules, whose amounts must not be used.
- `berekeningId` includes the number, so the same inputs with another version give another id. The
  ids in the examples follow; no amount changes.
- New operation `listRegelversies`, `GET /regelversies`: every published version with its number,
  date, what changed, and whether it is the current one or a fictional example.
- `GET /prognoses/{belastingjaar}` takes `regelversie`, the number of a published version to
  calculate with. Without it nothing changes. A malformed number gives 400, an unknown one 404.
- `GET /prognoses/{belastingjaar}` also answers 503 when the published versions cannot be read.

## 1.5.2 (2026-12-19)

A fix. No operation, field or amount changes.

- The current rules have version number 2026.2, so `spoor.parameterset.id` is `2026.2` in every
  example, and the calculation ids (`berekeningId`) in the examples follow. Until now these rules
  were called 2026.1; that number now belongs to a fictional earlier version, which the API does
  not offer yet.

## 1.5.1 (2026-12-18)

A fix. No operation, schema or example changes.

- The API reads which version of `pa_prognose_2026` is deployed for every evaluation. It used to
  keep the version it read first until the instance restarted, so a newly deployed decision was
  not used until then. A forecast now uses the latest deployment at once; `spoor.regelversie`
  still names the version that computed it. The cost is one extra read of the engine per
  evaluation.

## 1.5.0 (2026-12-14)

Additions only. The feedback form of the test band (acceptance only; owner's design of
14 December 2026, Task 2).

- A new tag, `Testomgeving`, for operations that exist only in the acceptance environment and
  are not part of the pages for Logius. They answer 404 unless the app setting `PA_OMGEVING` is
  `acc` or `lokaal`; a missing setting also means 404, the same `Niet gevonden` as an unknown
  income source.
- New operation `getFeedbackUitdaging`, `GET /feedback/uitdaging`: a signed ALTCHA challenge
  (protocol v1, `AltchaUitdaging`), valid for ten minutes, which the feedback form solves before
  it sends feedback. Without the app setting `ALTCHA_HMAC_KEY` it answers 503
  `Feedback is nu niet beschikbaar`, so a forgotten key leaves the form closed rather than open.
- New operation `createFeedback`, `POST /feedback`: turns a tester's message into a work item in
  the GitLab project of PA, with up to five screenshots (PNG or JPEG, as base64) in it, and
  answers 201 `{ nummer }`, the number of the work item. The message carries the solved
  challenge in `altcha`. Answers: 400 for a field that does not fit the limits of
  `FeedbackMelding` (also a screenshot whose first bytes do not match its media type), 413 for a
  body over 12,000,000 characters, 429 for a wrong or expired solution (`Controle niet gelukt`)
  or for more than 10 messages in 15 minutes from one address (`Te veel feedback verstuurd`), 404
  outside the acceptance environment, and 503 `Feedback is nu niet beschikbaar` when the
  challenge key or the GitLab settings are missing, or GitLab does not answer in time. The name
  and the email address end up in the work item only; the API logs neither.

## 1.4.0 (2026-12-11)

An addition only. Screen 8 shows the way back to the start as the action's own link, so the
page chooses nothing by an action's type (owner, 11 December 2026, Task 32).

- The action `bereken-later-opnieuw` gains `linkTekst` `Terug naar het begin` and `href` `/`,
  from `mock/teksten.js`, in every response that offers it and in every contract example.
  Both fields were already optional in `Actie`; its description now says what an internal and
  an external `href` look like.
- No schema, trace or fixture changes: the decision names the action by its type only.

## 1.3.0 (2026-12-11)

Additions only. Screen 6b can write every trace input for the citizen without guessing its type
(owner, 11 December 2026, Task 30a).

- Each `spoor.invoer[]` item gains the required `eenheid`: `EURO`, `DATUM`, `JAAR`, `JA_NEE`,
  `LAND`, `CODE` or `TEKST`. It is the API's knowledge of the input, the same for every value of
  it, also `null`. `LAND` (an ISO 3166 code, D03) is added to the six units first proposed, so
  the page writes a country as it does on screen 1b.
- A coded value (`CODE`) gains the optional `waardeTekst`, its words from `mock/teksten.js`:
  the kind of income (D06, `Pensioen`), the loonheffingskorting status (D10, `Ja`, `Nee`,
  `Onbekend`), a payer alias (D09) as the payer's name, and the scenario B instance as the
  chosen source's name or, when none was chosen (`null`), `Niet gekozen`.
- An empty value with a meaning gets `waardeTekst` too, whatever its unit: an empty end date
  (D08 `null`, unit `DATUM`) is an open-ended relation, which the decision counts to the end of
  the tax year and never names missing, so it reads `Geen einddatum` (owner, 11 December 2026).
  Any other missing value gets no words; it stays missing.
- `waarde` is unchanged: what the decision received. A replay, and `berekeningId`, use it only.
- The getPrognose trace examples, the stored traces and the fixtures are renewed from the rule
  engine (`test/dmn/replay.test.js`, `UPDATE_TRACES=1`); beyond the two fields, only the
  stored traces' test deployment (`regelversie`, `berekeningId`, `berekendOp`) changed.

## 1.2.0 (2026-12-11)

An addition only.

- New operation `getLoonheffingskorting`, `GET /loonheffingskorting/{bronId}`: one income
  source's row (`LhkRij`), as `listLoonheffingskorting` gives it, without asking the rule engine
  and without the F11 signal. An id that names no source in the tab's sandbox, also a malformed
  one, is `404` `Niet gevonden`. Screen 3b reads the payer's name and current status from it, so
  it no longer waits on Operaton (owner, 11 December 2026, Task 27).
- The `404` of `setLoonheffingskorting` is now the shared response `BronNietGevonden`, which
  both operations use. Same body; no change for a client.

## 1.1.0 (2026-12-10)

This minor version narrows two response fields that 1.0.x guaranteed: `OpbouwRegel.bedrag` is
now nullable, and an income source in `inkomen.perBron` now requires only `bronId` and `naam`
(both below). A strict client would treat that as breaking, which the version policy allows only
in a new major. It is a minor because no client of 1.0.x exists: the contract is pre-release,
and the first client (the front end's schemas) is generated from 1.1.0.

- Scenario B gains `extraInhoudingSoort` (`MEER`, `MINDER`, or `GEEN` when nothing changes) and
  `extraInhoudingBedrag` (never negative), as the balance has `soort` and `bedrag`, and a
  `tekst` for that kind; `extraInhoudingPerMaand` stays signed for the breakdown. Moving the
  credit to a payer that does not apply it now gives less withholding (`MINDER`), never a
  negative amount in the text (owner, Part 4 final review I1). Additions only.
- `keuzeInstanties`: under `NIET_BEREKENBAAR` without an income source the decision names no
  default (D05 in `status.ontbrekend`); then no payer is marked `standaard`, and the answer is
  200, not 503. Description only.
- A self-declared source of which nothing is received yet (`alOntvangen` 0) is named in
  `status.ontbrekend` as D14 with its `bronId`, and `vraag-ontbrekende-gegevens-op` names it,
  instead of the bare reason `UITKOMST_ONVOLLEDIG` (owner, Part 4 final review I3). No schema
  change.
- The new getPrognose example `lhk-onbekend`, from the rule engine's output, shows a reason
  `LHK_ONBEKEND` with its `bronId`, `signaal.aanvulling` and scenario B's `nietMeegerekend`.
- A provisional assessment that is not known to be paid (D22 missing) is passed on, not shown
  as 0: the breakdown row `VOORLOPIGE_AANSLAG` then has `bedrag` `null`, the decision leaves it
  out of the balance and names D22 in `status.ontbrekend` (status at most `INDICATIEF`). The
  new example `voorlopige-aanslag-onbekend` shows it (owner, 10 December 2026).
- Under `NIET_BEREKENBAAR`, an income source in `inkomen.perBron` may lack `alOntvangen`,
  `nogVerwacht` or `heelJaar` when that amount was not delivered or could not be made; it is
  left out, never 0. Only `bronId` and `naam` are required.
- `vraag-ontbrekende-gegevens-op` is offered for any missing item, also one about the person;
  its text names the payers only for items that have a `bronId`.
- Under `NIET_BEREKENBAAR` the trace's `tussenresultaten` leave out the rows of F04 to F10, the
  rules that produce amounts, so no calculated amount appears anywhere; `invoer` stays complete
  (owner, 10 December 2026).
- The trace examples (`bram`, `voorlopige-aanslag-onbekend`, `lh-ontbreekt`) are renewed from
  the rule engine's output: the complete inputs (D07 to D09 and the context included), the
  complete outcome per rule, real calculation ids, and the whole parameter set 2026.1 with the
  full source addresses (BD-box1, BD-zvw, BD-premies, BD-ahk) and BD-hk among the sources of the
  four bracket-1 rate rows. D20 (fiscal partner) now names the Belastingdienst as its source,
  as the mock delivers it. No schema change beyond the description of `tussenresultaten`.

## 1.0.1 (2026-12-10)

- Fix to match the spec's "The trace": the trace (`Spoor`) shows a missing input as
  `invoer[].waarde` `null` and a decision without an outcome as `tussenresultaten[].uitkomst`
  `null`, never as 0 or as a left-out item. A payer id (D09) appears only as a
  per-calculation alias (`P1`, `P2`, …), never the real id. The `lh-ontbreekt` example shows both. No client
  consumed 1.0.0, so no client changes.

## 1.0.0 (2026-12-10)

- Package and contract skeleton: the `pa-api` package for Node 22 (Azure Functions v4, Static
  Web Apps managed functions), its test and DMN-test configuration, the ADR ruleset and a
  contract with the `getOpenapi` operation only. The resources follow.
