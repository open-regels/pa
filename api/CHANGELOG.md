# Changelog

All notable changes to the PA API. Versions follow the policy in `README.md`.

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
