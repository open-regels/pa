# Publications of the PA rules

The PA decision `pa_prognose_2026` as formal publications in Turtle (`.ttl`), in the form the TTL
App (`open-regels/ttl-editor`, branch `acc`, CPRMV 0.4.1) reads and writes. They are examples:
nothing here has been published to TriplyDB, and parameter set 2026.1 is not yet confirmed.

| File                                  | Contents                                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| `2026.1/pa-prognose-2026.ttl`         | The rules as they run now, with the public deployment of `dmn/pa_prognose_2026.dmn` |
| `2026.1/assets/`                      | The logo the publication links to                                                   |
| `2026.2-example/pa-prognose-2026.ttl` | A second publication of the same service after a rule change. **Fictional**         |
| `2026.2-example/pa_prognose_2026.dmn` | The DMN of that publication: `zvwTarief` 5 % instead of 4,85 %, set id `2026.2`     |

The example model is kept out of `dmn/`, because the deploy scripts deploy every file there.
Never deploy it to `operaton.open-regels.nl`.

## How the model maps to the TTL App

| Part of PA                                       | Tab in the TTL App | In the `.ttl`                                           |
| ------------------------------------------------ | ------------------ | ------------------------------------------------------- |
| The forecast                                     | Service            | `cpsv:PublicService`, with one `cv:Output`              |
| Wet inkomstenbelasting 2001                      | Legal              | `eli:LegalResource`                                     |
| F01 to F12, arbeidskorting, credits, Zvw, acties | Rules              | 16 `cprmv:TemporalRule`, the logic in words             |
| Parameter set 2026.1                             | Parameters         | 31 `cprmv:ParameterWaarde`, with source and status      |
| The articles of four laws                        | Policy (CPRMV)     | 18 `cprmv:Rule`, quoted, in one `cprmv:RuleSet` per law |
| `pa_prognose_2026.dmn`                           | DMN                | `cprmv:DecisionModel`, four inputs and one output       |
| The inputs and the output                        | Concepts           | `skos:Concept`                                          |

The quotes come from the official law repository (`repository.officiele-overheidspublicaties.nl`),
in the versions in force on 18 December 2026; `[…]` marks where one is cut. The input values are
those of the fictional Bram. The Belastingdienst is named as the competent authority because it
carries out these laws. It has not reviewed or approved these files.

## From a rule change to the PA App

1. Change the rule or value in the DMN and give the parameter set a new id. Validate it:
   `npm run validate:dmn`.
2. Import the last `.ttl` in the TTL App. Change the same rule or value on the Rules or Parameters
   tab.
3. On the DMN tab, clear the imported DMN, upload the new one and deploy it **signed in as an
   author**. A signed-out deployment goes to the tenant `TestOnly`, which PA does not read.
4. Run the test on the DMN tab: it fills in the inputs, the output and the concepts. Then download
   the `.ttl`, delete the one invalid line (gap 2 below), import the file again and publish it.
5. The next forecast in PA uses the new version. Nothing is restarted and no code changes. Screen
   6b shows the new parameter set.

Shown on the local engine on 18 December 2026, in one API process that kept running: balance
€ 8.740,29 with set 2026.1, € 8.815,29 after deploying 2026.2 (0,15 % of € 50.000 more Zvw), and
€ 8.740,29 again after going back. To repeat it, deploy the example on the **local** engine and
reload the forecast; `bash scripts/deploy-dmn-local.sh --force` goes back to `dmn/`.

### What still needs code

- A new parameter, reason or action code: it needs a Dutch text in `api/src/mock/teksten.js`.
  Without one the forecast fails.
- A new input, or another shape of the result.
- Another tax year: the API evaluates the key `pa_prognose_2026`, and F01 accepts only 2026.

### What to watch

- Both PA sites use the same public engine (spec, D10), so a deployment changes `acc` and the
  stable site at the same moment.
- `npm run test:dmn` tests `dmn/`. Commit a model there before or with its deployment, or the
  tests cover another model than the one PA runs.
- The TTL App names its deployment `pa_prognose_2026`, the scripts name theirs `pa-dmn`. After a
  deployment from the App, `deploy-dmn-public.sh` can report "no changes" and leave the App's
  version active, because it compares with the last `pa-dmn`.

## Gaps in the TTL App

Found with the generator on `acc` (v2026.12.4):

1. **It reads rules from decision tables only.** The 18 PA decisions are FEEL expressions, so the
   DMN gives no rules or parameters. They are filled in by hand, and nothing checks that the
   `.ttl` and the DMN agree.
2. **A result that is an object makes the file invalid.** After a test the App writes
   `schema:value [object Object]`. That line was removed here by hand. An imported DMN section is
   kept as it is, so the correction survives an import.
3. **One law per service.** Every rule `cpsv:implements` the Wet inkomstenbelasting 2001, also F11
   (Wet op de loonbelasting 1964), the Zvw rule, and F12 and acties, which rest on no law.
4. **A rule cannot point to its article.** The "extends" field may only name another rule (SHACL).
   The article is in the rule's text, and the rule code is with the article.
5. **A new publication replaces the old one**, as the graph is named after the organisation and the
   service. Keep earlier versions in git.

The alternative is to move the parameters to a decision table in the DMN. The App would then read
them from the model, which closes most of gap 1.
