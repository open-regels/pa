# Publications of the PA rules

The PA decision `pa_prognose_2026` as formal publications in Turtle (`.ttl`), in the form the TTL
App (`open-regels/ttl-editor`, branch `acc`, CPRMV 0.4.1) reads and writes. Each folder holds one
version: its publication and its DMN, for the upload in the TTL App, and `request-body.json` to test
the DMN with.

| Version  | Rules                                                            | Role                           |
| -------- | ---------------------------------------------------------------- | ------------------------------ |
| `2026.2` | The rules PA runs; the DMN is the same file as the one in `dmn/` | Current version, the default   |
| `2026.1` | Those rules with a made-up Zvw exemption over the first € 10.000 | Earlier version, **fictional** |

With 2026.1 Bram pays € 485,00 less (4,85 % of € 10.000). That exemption has never existed; the
version is there to show how PA handles more than one. Neither parameter set is confirmed by the
Belastingdienst.

The DMN of 2026.1 is kept out of `dmn/`, because the deploy scripts deploy every file there.
`npm run test:api` checks that the number, the parameters and the values in the DMN and the `.ttl` of
each version agree. `npm run test:dmn` tests both versions on Operaton and on edge-rule-engine.

## What is published

Both versions were published in the dataset `RONL` on 19 December 2026, first 2026.1 and then 2026.2.
There is one graph for the service, with the texts of 2026.2 and the list of both versions. The
`.ttl` files here are the published ones, with their deployment ids, with one difference: the test in
the TTL App had replaced the names and definitions of the five concepts by general text, and here
they have their own texts again. `RONL` gets those with the next publication.

PA follows this publication from contract 1.6.0 on; the stable site does so after its next release. The steps for a new version are under "From a rule change to
the PA App".

## Testing with `request-body.json`

The body holds the inputs of the fictional Bram, lijfrente included, exactly as the API sends them. It is
the same in both folders; only the outcome differs:

| Outcome             | 2026.1   | 2026.2   |
| ------------------- | -------- | -------- |
| `parameters.id`     | 2026.1   | 2026.2   |
| `zvw.verschuldigd`  | 2182.5   | 2667.5   |
| `scenarios.A.saldo` | 10150.49 | 10635.49 |

The inputs are objects and a list, so their type is `Json`. The TTL App fills in `String`, which does
not work for this model.

## How the model maps to the TTL App

| Part of PA                                       | Tab in the TTL App | In the `.ttl`                                           |
| ------------------------------------------------ | ------------------ | ------------------------------------------------------- |
| The forecast                                     | Service            | `cpsv:PublicService`, with one `cv:Output`              |
| Wet inkomstenbelasting 2001                      | Legal              | `eli:LegalResource`                                     |
| F01 to F12, arbeidskorting, credits, Zvw, acties | Rules              | 16 `cprmv:TemporalRule`, the logic in words             |
| Parameter set 2026.2                             | Parameters         | 31 `cprmv:ParameterWaarde`, with source and status      |
| The articles of four laws                        | Policy (CPRMV)     | 18 `cprmv:Rule`, quoted, in one `cprmv:RuleSet` per law |
| `pa_prognose_2026.dmn`                           | DMN                | `cprmv:DecisionModel`, four inputs and one output       |
| The inputs and the output                        | Concepts           | `skos:Concept`                                          |

The quotes come from the official law repository (`repository.officiele-overheidspublicaties.nl`),
in the versions in force on 18 December 2026; `[…]` marks where one is cut. The input values are
those of the fictional Bram. The Belastingdienst is named as the competent authority because it
carries out these laws. It has not reviewed or approved these files.

## From a rule change to the PA App

1. Change the rule or value in the DMN and give the version tag and the parameter set the next
   number. Validate it: `npm run validate:dmn`.
2. Import the last `.ttl` in the TTL App. Change the same rule or value on the Rules or Parameters
   tab.
3. On the DMN tab, clear the imported DMN, upload the new one and deploy it **signed in as an
   author**. A signed-out deployment goes to the tenant `TestOnly`: do not
   publish that one.
4. Replace the request body by the contents of `request-body.json` and run the test. It fills in the
   inputs, the output and the concepts, and replaces the texts of the concepts by general ones:
   write them back on the Concepts tab.
5. Fill in what changed, tick "Example, not for real use" for made-up rules, and publish in `RONL`.
   Earlier versions stay in the list. Check that the dataset has one graph for the service: the
   Linked Data Explorer backend replaces the earlier one since linked-data-explorer #481.
6. Within 5 minutes both PA sites use the new version. Nothing is restarted and no code changes.
   Screen 6b shows its number.
7. In git: a folder for the version with the DMN, the published `.ttl` and `request-body.json`, the
   same DMN in `dmn/`, and the version in `api/src/regels/opgenomen.js`, the list for a local engine.
   Add the number to `VERSIES`, and change `HUIDIG`, in `api/test/publicaties.test.js`.
   `npm run test:api` checks that these agree.

### What still needs code

- A new reason or action code: it needs a Dutch text in `api/src/mock/teksten.js`. Without one the
  forecast fails. A new parameter needs none when it has a `naam` in the DMN.
- A new input, or another shape of the result.
- Another tax year: the API evaluates the key `pa_prognose_2026`, and F01 accepts only 2026.

### What to watch

- Both PA sites read the same publication (see above for the stable site), so a new version reaches `acc` and the stable site at the
  same moment. A deployment that is not published changes neither.
- The deployment of a published version must stay on the engine, also for an earlier version: without
  it, that version gives a 503.
- `npm run test:dmn` tests `dmn/`. Commit a model there before or with its publication, or the
  tests cover another model than the one PA runs.
- Publish from the TTL App, which records the deployment id. A deployment by `deploy-dmn-public.sh`
  is not in any publication, so PA does not use it.

## Gaps in the TTL App

Found with the generator on `acc` (v2026.12.4):

1. **It reads rules from decision tables only.** The 18 PA decisions are FEEL expressions, so the
   DMN gives no rules or parameters. They are filled in by hand, and nothing checks that the
   `.ttl` and the DMN agree.
2. **A result that is an object made the file invalid.** Fixed with the version list (ttl-editor #339).
3. **One law per service.** Every rule `cpsv:implements` the Wet inkomstenbelasting 2001, also F11
   (Wet op de loonbelasting 1964), the Zvw rule, and F12 and acties, which rest on no law.
4. **A rule cannot point to its article.** The "extends" field may only name another rule (SHACL).
   The article is in the rule's text, and the rule code is with the article.
5. **A new publication replaces the old one**, as the graph is named after the organisation and the
   service. The version list stays, the texts of earlier versions do not. Keep those in git.

The alternative is to move the parameters to a decision table in the DMN. The App would then read
them from the model, which closes most of gap 1.
