# 0002: PA's repository is the source of truth for the DMN

- **Date:** 18 December 2026
- **Status:** taken by the owner

## Context

`pa_prognose_2026.dmn` is used by PA, edge-rule-engine and PRA. Each repository holds a copy made by hand. They are identical today, but nothing keeps them so.

## Decision

The model in `dmn/` of `open-regels/pa` is the source. PA publishes it, Operaton and CPRMV serve it, and edge-rule-engine and PRA fetch it by version.

## Consequences

- A rule changes in PA first, never in a copy.
- Operaton numbers versions per engine, so the publication needs a version of its own. How is for job 2 of phase 0.
- Until then the copies stay, pinned to a PA commit.
