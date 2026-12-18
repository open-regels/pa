# Publishing the PA rules with the TTL App: short design

Approved by the owner in conversation on 18 December 2026 ("build A first").

- **Why:** to learn whether and how the PA rules can be published with the TTL App and deployed to
  Operaton, so that a rule change becomes a new publication which the PA App follows without a
  code change.
- **Goals:** an example `.ttl` of parameter set 2026.1; a second one, with its DMN, after a changed
  value; PA using a new deployment without a restart; a local demonstration.
- **Not now:** publishing to TriplyDB, deploying to the public engine, changing the TTL App, its v2
  (`feat/cpsv-v2-example`, in progress; `acc` is the reference), or the rules themselves.

## Approaches

- **A. Leave the DMN as it is (chosen).** Rules and parameters are filled in on the App's own tabs.
  Quick, but the DMN and the `.ttl` are kept in step by hand.
- **B. Move the parameters to a decision table.** The App reads them from the DMN: one source, but
  the model has to be reworked and tested again. Possible next step.

## Decisions

- One `.ttl` per publication, rendered with the App's generator on `acc`. The laws besides the Wet
  IB 2001 come in as rule sets, so separate files per law are not needed.
- The API reads the deployed version for every evaluation instead of once per instance. This costs
  one short request and needs no cache period (API 1.5.1).
- The changed value is fictional, says so in its source, and stays out of `dmn/`.

The mapping, the steps, the result and the gaps found are in `publications/README.md`.
