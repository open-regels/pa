# 0003: the roadmap lives in the repository

- **Date:** 18 December 2026
- **Status:** taken by the owner

## Context

The roadmap was proposed in a Claude Doc, where a change is not reviewed together with the work it steers.

## Decision

The roadmap is `docs/roadmap.md`, with one decision record per choice in `docs/decisions/`. Each job has a spec and a plan in `docs/superpowers/`.

## Consequences

- The Claude Doc is the original proposal and is no longer updated.
- The roadmap changes through a pull request, at each gate.
- A record is not rewritten when a decision changes: a new record replaces it and both say so.
