# Changelog

All notable changes to the PA API. Versions follow the policy in `README.md`.

## 1.1.0 (2026-12-10)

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
