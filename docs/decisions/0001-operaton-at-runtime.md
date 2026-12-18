# 0001: Operaton stays the reference at runtime

- **Date:** 18 December 2026
- **Status:** taken by the owner

## Context

edge-rule-engine evaluates the same DMN as Operaton, without a server. It could replace Operaton in `api/`, but it is new (0.1.0) and so far compared with Operaton only in its own repository.

## Decision

The PA API keeps evaluating on Operaton. edge-rule-engine runs only in PA's CI for now, where it must give the same outcome as Operaton.

## Consequences

- edge-rule-engine is a test dependency, and is not part of what is deployed.
- A difference between the engines blocks a deploy.
- The roadmap looks at this again at gate G2.
