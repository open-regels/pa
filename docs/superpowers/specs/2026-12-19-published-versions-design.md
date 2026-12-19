# PA follows the published versions of its rules: design for phase 0, job 2

Status: approved by the owner on 19 December 2026, with approach A.
Roadmap: `docs/roadmap.md`, "Phase 0: order of work"; decision record 0002.

## Why

With the TTL App (`open-regels/ttl-editor`) an organisation publishes a service with its rules, or a
new version of it. The goal for PA is that users find newly published services and tell their
versions apart. The latest version is the default; where necessary, the user picks an earlier one in
PA.

This job takes the first step: the versions of the one service PA has, `pa-prognose-2026`. Today PA
takes whatever was last deployed to Operaton, published or not. The publication has no version
number, and a new one replaces the old one.

## Goals

- The publication decides which rules PA uses. Deploying a DMN is no longer enough; it must be
  published too.
- A publication lists all versions of its rules, with the exact deployment of each.
- The citizen's journey uses the current version. An earlier one can be picked to look back.
- The route is shown with a fictional version 2026.2 that changes a rule, not only a value.

## Not now

- Finding other services than `pa-prognose-2026`, or another tax year.
- Versions that need other inputs than the current ones (the next round).
- The full texts of earlier versions in TriplyDB. They stay in git (`publications/`).
- CPRMV 0.4.4 and the CPSV editor v2 (ttl-editor #337). Its principles are followed here: a
  published version is not overwritten, and one version is current. Reading the publication is one
  module in PA, so a later move changes that module only.
- Other users of the decision on the public Operaton. They may see version 2026.2; that is accepted
  (owner, 19 December 2026).

## Approaches

- **A. A version list in the publication (chosen).** Small change to the TTL App. The rest of the
  publication describes the current version, as now.
- **B. A complete publication per version.** Keeps all texts searchable, but every resource needs an
  address per version, and the public site and the Linked Data Explorer would list the service
  twice until they change.
- **C. Versions from Operaton only.** No change to the TTL App, but deployed is then the same as
  published, which misses the goal.

## The version number

- A version has a number of its own, such as `2026.1`: the tax year and a sequence number. Any change
  to a rule or a value gives a new number. It is independent of Operaton's number (now 2).
- The DMN carries it as `camunda:versionTag` on the entry decision. The parameter set keeps its own
  id; in 2026.1 and 2026.2 they happen to be equal.
- The tag lets PA check that a publication and a deployment belong together. Tried on 19 December
  2026 without deploying: the Linked Data Explorer validates a tagged file without errors, and
  edge-rule-engine gives the same result for Bram.
- So `dmn/pa_prognose_2026.dmn` gets the tag `2026.1`, and is deployed and published once more. The
  rules do not change.

## The publication

The list uses DCAT 3 terms, on the service:

```turtle
<https://regels.overheid.nl/services/pa-prognose-2026>
    dcat:hasCurrentVersion <https://regels.overheid.nl/services/pa-prognose-2026/versions/2026.2> ;
    dcat:hasVersion <https://regels.overheid.nl/services/pa-prognose-2026/versions/2026.2> ,
                    <https://regels.overheid.nl/services/pa-prognose-2026/versions/2026.1> .

<https://regels.overheid.nl/services/pa-prognose-2026/versions/2026.2> a dcat:Resource ;
    dcat:version "2026.2" ;
    dcat:previousVersion <https://regels.overheid.nl/services/pa-prognose-2026/versions/2026.1> ;
    dct:issued "2027-01-15"^^xsd:date ;
    adms:versionNotes "Over de eerste € 10.000 inkomen betaalt u geen bijdrage Zvw."@nl ;
    adms:status <http://purl.org/adms/status/UnderDevelopment> ;
    dct:identifier "pa_prognose_2026" ;
    cprmv:deploymentId "…" .
```

- `dct:issued` is the publication date. The tax year the rules apply to does not change.
- `adms:status` is `Completed`, or `UnderDevelopment` for a version that is not for real use.
  PA calls the second one fictional on screen.
- The type is not `cprmv:DecisionModel`: the Linked Data Explorer would then list every version as
  a decision of its own.
- "Current" is stated in the publication. PA compares no dates.

## The TTL App

- **The number comes from the DMN.** The App reads `camunda:versionTag` from the uploaded file; nobody
  types it. A DMN without a tag gives no list, so other services do not change.
- **Two fields** on the DMN tab: what changed, and whether the version is for real use.
- **Publishing** writes this version as the current one, with the deployment id and decision key,
  above the earlier versions.
- **Importing** a `.ttl` keeps the list, also when the DMN is then cleared and replaced. Publishing
  directly after an import works too: the version, deployment and key come from the imported file.
- **The invalid line** `schema:value [object Object]`, written after a test with an object as outcome,
  is fixed in this job. Until now it had to be removed by hand, which forced a new import.
- **A version for real use is kept.** Before publishing, the App reads the list in the target
  dataset. It stops, and says why, when such a version would disappear or get another deployment. A
  version that is not for real use may disappear: publishing the 2026.1 file again takes the example
  away.
- **When the list cannot be read,** the App stops if the form or the imported file holds a version.
  For any other service it warns and continues.

## Two datasets

| Dataset       | Holds                          | Read by                             |
| ------------- | ------------------------------ | ----------------------------------- |
| `RONL`        | 2026.1                         | the stable PA site, the public site |
| `PublishTest` | 2026.1 and, as current, 2026.2 | `acc`                               |

`PublishTest` exists and holds test publications already. Each site gets its dataset's address as an
app setting of its Static Web App. The API asks TriplyDB without a login; the request holds no
personal data.

## The two files

| File                                       | Contents                                                                                                    | Published in             |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------ |
| `publications/2026.1/pa-prognose-2026.ttl` | The current rules, with a list that holds 2026.1 only                                                       | `RONL` and `PublishTest` |
| `publications/2026.2/pa-prognose-2026.ttl` | The rules with the fictional Zvw exemption, and a list with 2026.2 as current and 2026.1 as earlier version | `PublishTest`            |

Each folder also holds the DMN file of its version, `pa_prognose_2026.dmn`, for the upload in the TTL
App. `dmn/` stays the source of the version PA runs (record 0002); a test checks that the copy in
`publications/2026.1/` is identical to it.

They are published one after the other. In `PublishTest` the second replaces the first: 2026.1 stays
in the list with its deployment, so PA can still use it, while its full texts are then in `RONL` and
in git (approved by the owner, 19 December 2026).

## PA

### The API

- **One module reads the publication** (`api/src/regels/`): the version list of the service, from
  the SPARQL address in `REGELVERSIES_SPARQL_URL`. It gives a checked list, or an error.
- **The list is kept for 5 minutes.** When TriplyDB does not answer, a list read in the past 24 hours
  by the same process is used. Without one, the forecast gives the existing 503. PA never falls
  back to "the newest on Operaton".
- **Evaluating.** The client finds the decision by deployment id and key, checks its version tag
  against the published number, and evaluates it by definition id, as it does now. A difference or a
  missing deployment is an error (503), not another version.
- **Locally and in CI** there is no publication to read. A recorded list in the repository takes its
  place, and the version tag, instead of the deployment id, finds the decision on the local engine.
  The API allows this only for an engine on `localhost`. The local and CI deployments then hold
  2026.1 and the example. In the recorded list 2026.1 is current, so
  the existing walkthroughs keep their amounts. A second recorded list, with 2026.2 current, has a
  walkthrough of its own that covers the notice and screen 6c.
- **Scripts.** `scripts/evaluate-bram.mjs` finds the decision by version tag instead of taking the
  newest.

### The contract (a minor version)

- `GET /regelversies`: every version with `nummer`, `huidig`, `gepubliceerdOp`, `wijziging` and
  `fictief`.
- `GET /prognoses/2026?regelversie=2026.1`: the forecast with that version. Without it, the current
  version. A malformed number gives 400, an unknown one 404.
- `spoor.regelversie` gains `nummer`, `huidig` and `fictief`. The calculation id includes the number.

### The screens

- **The journey** (screens 1 to 8) always uses the current version.
- **Screen 6b** shows the version number under `Rekenregels`, and a link to the new screen.
- **Screen 6c, `/uitleg/regelversies`:** the versions, newest first, with date and what changed. The
  user picks an earlier one and sees the main amounts of both versions side by side.

```
Versies van de rekenregels
We rekenen altijd met de nieuwste regels. Hier ziet u wat uw prognose was met eerdere regels.

  Versie 2026.2  (huidige versie)   Fictief voorbeeld
    Over de eerste € 10.000 inkomen betaalt u geen bijdrage Zvw.
  Versie 2026.1
    Eerste versie.                  [Vergelijk met de huidige versie]

  Uw prognose                    Versie 2026.2 (nu)   Versie 2026.1
  Inkomstenbelasting en premies  …                    …
  Bijdrage Zvw                   …                    …
  Ingehouden loonheffing en Zvw  …                    …
  Verwacht saldo                 …                    …

  De bedragen van versie 2026.1 gelden niet meer. Gebruik ze niet.
```

- The table shows amounts the API delivers. PA does not calculate the difference.
- When the current version is fictional, the last line reads instead: "Versie 2026.2 is een fictief
  voorbeeld. Gebruik deze bedragen niet."
- An earlier version offers no actions and no next step.
- The chosen version is in the address (`?vergelijk=2026.1`), which holds no personal data.
- **Fictional rules are named** wherever a forecast made with them is shown: a notice on screens 4
  to 8, 6b and 6c. The final Dutch copy is for the owner's B1 review.

### A new parameter needs no code

Now a forecast fails when a parameter has no Dutch text in `api/src/mock/teksten.js`. From now on a
parameter in the DMN may carry its own name (`naam`), which then goes first; the texts stay for the
parameters that have none. The name sits in the DMN, not in the publication as proposed earlier,
because the publication holds the parameters of the current version only, and an earlier version
needs its names too.

## The example, version 2026.2 (fictional)

It replaces the example in `publications/2026.2/`.

|            | 2026.1                      | 2026.2                                            |
| ---------- | --------------------------- | ------------------------------------------------- |
| Zvw due    | rate × min(income, maximum) | rate × max(0, min(income, maximum) − exemption)   |
| Rate       | 4,85 %                      | 4,85 %                                            |
| Parameters | 31                          | 32: `zvwVrijstelling`, € 10.000, named in the DMN |

- For Bram the contribution is € 485,00 lower (€ 10.000 × 4,85 %), and so is the amount to pay.
- The rest of the model is the same. The amount payers withhold does not change.
- The DMN tests cover it on both engines: an income below, at and above € 10.000, and above the
  maximum.

## Order of work

Two plans, one per repository. They can be built side by side, because PA uses the recorded list. PA
can be merged only after step 2.

1. **TTL App:** merged and deployed. **PA:** a small pull request first, with only the version tag in
   `dmn/pa_prognose_2026.dmn`, because step 2 needs the tagged file.
2. **Owner:** deploy the tagged 2026.1 from the TTL App, signed in as an author, and publish it in
   `RONL` and `PublishTest`. It has to be the App: it records the deployment id, which the deploy
   script does not.
3. **PA:** the example, the API, the contract and the screens; merged to `acc`.
4. **PA release:** the stable site follows `RONL`.
5. **Owner:** deploy 2026.2 from the App and publish it in `PublishTest`. This comes after the
   release, because until then the stable site takes the newest deployment on Operaton.
6. **Before the usability round** (job 5): the owner publishes the 2026.1 file in `PublishTest` again,
   so participants do not see fictional amounts.

### Publishing a version in the TTL App

1. Import the `.ttl` of the version. Its rules, parameters and version list come along.
2. On the DMN tab, clear the imported DMN. Upload the DMN file of the version, deploy it signed in as
   an author, and run the test.
3. Fill in what changed, and whether the version is for real use.
4. Publish. Save the `.ttl` too, and put it in `publications/` in git.

## Done when

- `acc` uses 2026.2 after publishing, without a code change or a restart, and shows 2026.1 next to
  it. The stable site still uses 2026.1.
- Deploying a DMN without publishing it changes nothing in PA.
- A new publication from the TTL App keeps the earlier versions.
- Both engines agree on both versions.

## Left to the builder

File names and module layout, the exact SPARQL query, how the TTL App arranges the fields, and the
components on screen 6c, within the rules of `CLAUDE.md`.
