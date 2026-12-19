# PA API

The API behind the Persoonlijke Assistent dashboard. It returns what each page needs, already
decided: statuses, final amounts, allowed actions (`acties`) and the texts a citizen must see.
The front-end only presents them. Data and login are mocked; the forecast comes from the
Operaton decision in `../dmn/` (see `../dmn/README.md`).

The contract is `openapi.yaml` (OpenAPI 3.0.3). It is served at `/api/v1/openapi.json`, and
the `API-Version` header is read from it, so the two cannot drift apart.

## Layout

Planned; directories appear as the tasks of the plan add them.

| Path             | Contents                                                   |
| ---------------- | ---------------------------------------------------------- |
| `openapi.yaml`   | The contract, with an example for every response           |
| `src/core/`      | Routing, problem responses, scenarios                      |
| `src/resources/` | One handler per resource; each decides what its page shows |
| `src/mock/`      | Mock persons, sources and texts (`teksten.js`)             |
| `src/operaton/`  | The Operaton client                                        |
| `src/functions/` | The Azure Functions entry point                            |
| `test/`          | Contract helpers, and the DMN tests in `test/dmn/`         |
| `CHANGELOG.md`   | Changes per version                                        |

## Running and testing

The API runs on Node 22, as Azure Static Web Apps managed functions. In development a Vite
plugin serves it inside the front-end's dev server, so `npm run dev` in the repository root
runs both. Local setup is in `../docs/runbook.md`.

From the repository root:

| Command                 | Purpose                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `npm run test:api`      | API tests; every response is validated against the contract        |
| `npm run test:dmn`      | DMN tests against the local Operaton (`test/dmn/`, run serially)   |
| `npm run lint:contract` | The contract against the Dutch API Design Rules (`.spectral.yaml`) |

`.spectral.yaml` is the ADR ruleset, copied as is; its first line names the source and the
download date. The relative server URL `/api/v1` gives one accepted `servers-use-https`
warning.

## Examples

Every response in `openapi.yaml` has at least one example, under its media type
(`examples.<name>.value`). A test checks that each response has one and that each is valid
against its schema. The front-end tests use them as fixtures, and they serve as the example
requests and responses Logius asks for.

When a handler's output changes, update its example in the same commit.

## Versiebeleid (version policy)

- The major version is in the path (`/api/v1`). `info.version` and the `API-Version` header
  carry the full semantic version.
- Additions that existing clients can ignore (new fields, new operations, new action types,
  a link on an existing action) raise the minor version. Fixes raise the patch version.
- A breaking change is only made in a new major version (`/api/v2`). The previous major version
  is served alongside for at least six months. Its responses then carry the `Deprecation` and
  `Sunset` headers, and the change is announced in `CHANGELOG.md` before release.
- Every response in the contract has an example, which the API tests validate against its
  schema.

A version change touches `info.version` in `openapi.yaml`, its `ApiVersion` header example, and
`CHANGELOG.md`.

## The version of the rules

With a public engine the API calculates with the version of the rules that is published as the
current one, never with the newest deployment on the engine. It reads the list that the TTL App
publishes in TriplyDB (`src/regels/`), finds the decision by the deployment the list names, and
checks that its version tag is the published number.

| Setting                   | Purpose                                                                     |
| ------------------------- | --------------------------------------------------------------------------- |
| `REGELVERSIES_SPARQL_URL` | The SPARQL address of the dataset with the publication, `https:`; no secret |

- A list is used for 5 minutes, so a new publication counts within that time without a restart.
- When TriplyDB does not answer, the last list stays in use for up to 24 hours after it was read, in
  the same process. The next attempt comes after a minute.
- Without a usable list, or without the setting, there is no forecast: 503. The same holds when the
  deployment is missing or has another version tag.
- An engine on `localhost` uses the recorded list, `src/regels/opgenomen.js`, and finds the decision
  by version tag. The setting is ignored there.

## Feedback (acc only)

`GET /feedback/uitdaging` and `POST /feedback` belong to the test band's feedback form, not to
the pages for Logius. They exist only in the acceptance environment and fail closed: they answer
404 unless `PA_OMGEVING` is `acc` or `lokaal` (unset, `stable` or anything else also means 404).
`POST /feedback` creates a work item in GitLab. Settings, read from the app settings:

| Setting               | Purpose                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `PA_OMGEVING`         | `acc` or `lokaal` switches the operations on; also the label on the work item  |
| `GITLAB_TOKEN`        | Project access token on `showcases/pa` (Reporter, scope `api`); secret         |
| `GITLAB_PROJECT_PATH` | The project, `showcases/pa`                                                    |
| `ALTCHA_HMAC_KEY`     | Key that signs and verifies the ALTCHA challenge; without it the answer is 503 |

`GITLAB_BASE_URL` is optional (default `https://git.open-regels.nl`). Without the GitLab settings,
`POST /feedback` answers 503 with a `burgerActie`. The stable release has `PA_OMGEVING=stable`
and nothing else, so it answers 404.

## Logs

Logs carry the name of an error only, never its message (see `../SECURITY-PIPELINE.md`).
