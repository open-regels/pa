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

## Logs

Logs carry the name of an error only, never its message (see `../SECURITY-PIPELINE.md`).
