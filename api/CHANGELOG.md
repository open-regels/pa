# Changelog

All notable changes to the PA API. Versions follow the policy in `README.md`.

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
