# Persoonlijke Assistent: baseline design

Date: 9 December 2026
Status: draft for the owner's review. Written in the session that set up `open-regels/pa`, from
the handoff of 9 December 2026 (`docs/pa-handoff/`, not committed), the functional design v0.2
and the LVG reference repository (`open-regels/lvg`, branch `acc`). Open points O1 to O9 of the
handoff were asked one at a time and answered by the owner on 9 December 2026; the answers are
under "Decisions".

## Intent

The Persoonlijke Assistent (PA) helps a citizen who has the AOW age and gets income from
several payers answer one question: **"Houd ik over 2026 genoeg belasting in, of moet ik
straks bijbetalen?"** Each payer withholds tax as if its payment were the citizen's only
income. Over the year the progressive rates, the phasing out of credits and, above all, a
loonheffingskorting applied at more than one payer add up to a large, unexpected bill on the
annual assessment. The design's reference citizen, Bram, gets AOW, two pensions and a
lijfrente, ticked "ja" for the loonheffingskorting at three payers, and is on course to owe
over € 10.000.

The baseline is a sandbox. It shows the eight screens of the functional design's chapter 6
end to end on mock data, with the rules F01 to F12 and the 2026 parameters running as DMN on
Operaton, and a trace that makes every forecast reproducible. Later iterations deepen the
rules (the scenarios T03, T04, T06, T07 and T11), connect real sources and certify the
parameter set.

The baseline is built so the functional design can be checked against something that runs:
each screen below lists its elements, its data and its states, and each rule its inputs and
outputs.

## Sources

| Source                                | Location                                                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Functional design v0.2 (J.A. Lukkien) | `docs/Integraal functioneel ontwerp MVP PersoonlijkeAssistent v0.2.docx`                                                                               |
| Wireframes, chapter 6 of the design   | `docs/designs/fo-v0.2/*.png` (the 15 slides, extracted)                                                                                                |
| Handoff with decisions D1–D11, O1–O9  | `docs/pa-handoff/README.md` (local only; its content is recorded here)                                                                                 |
| Reference codebase                    | `https://github.com/open-regels/lvg`, branch `acc`                                                                                                     |
| Official 2026 parameters              | Belastingdienst, per value in "Parameter set 2026.1"                                                                                                   |
| Operaton                              | `operaton.open-regels.nl` (public), `localhost:8081` (local, version 2.1.5)                                                                            |
| DMN validator                         | Linked Data Explorer backend, `POST /v1/dmns/validate` (`localhost:3001`; contract in `linked-data-explorer`, `packages/backend/openapi/openapi.yaml`) |

## Decisions

### Handoff decisions, 9 December 2026

Settled by the owner before this session; copied from the handoff and not reopened.

| #   | Subject                    | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Where the code lives       | New public repository `open-regels/pa`. LVG is the template: same stack, CI, supply-chain gates, `CLAUDE.md` working rules, repository layout. LVG itself is not changed.                                                                                                                                                                                                                                                                                                            |
| D2  | Shell                      | Own "Persoonlijke Assistent" shell as in the wireframes (header "Persoonlijke Assistent", "Mijn account"), not the MijnOverheid stand-in frame. LUX and Logius's code rules still apply, so a later MijnOverheid route stays open.                                                                                                                                                                                                                                                   |
| D3  | Rule engine                | Rules F01–F12 and the 2026 parameters live as versioned DMN in `dmn/`, evaluated by Operaton. `api/` only gathers the data, calls Operaton and shapes the response.                                                                                                                                                                                                                                                                                                                  |
| D4  | Baseline scope             | Tooling, CI, shell, contract, mocked sources, DMN and all 8 screens end to end on mock data, with Bram (T01) as default plus the status scenarios T02, T05 and T08.                                                                                                                                                                                                                                                                                                                  |
| D5  | Missing parameters         | Zvw parameters and the tax/premium split, which the design does not give, come from the official Belastingdienst 2026 tables, each with a source link, flagged "te bevestigen". Any result that uses a flagged parameter is at most INDICATIEF until the fiscal team certifies the set.                                                                                                                                                                                              |
| D6  | Mock Bram's birth date     | Born in 1958, AOW from 2025, so AOW age for all of 2026; the whole-year formulas and T01 apply as written. The mock records that this differs from the design's 1959.                                                                                                                                                                                                                                                                                                                |
| D7  | Conflicting credit figures | The DMN uses the design's formulas; tests expect the formula results (AHK € 748,82 at € 55.000 and € 589,07 at € 60.000). Every mismatch with the design's stated figures is an erratum.                                                                                                                                                                                                                                                                                             |
| D8  | When is a result BEREKEND  | Every item marked "Verplicht" in D01–D15 is present from a source; D08 and D13 only when they apply. A self-declared lijfrente gives INDICATIEF. Missing D14 or D15 for any income source gives NIET_BEREKENBAAR. With D5, mock Bram shows INDICATIEF; a test with the parameter set marked confirmed proves the BEREKEND path.                                                                                                                                                      |
| D9  | Storage                    | LVG's sandbox exactly: a random UUID per browser tab in `sessionStorage`, sent as a header; the API keeps that tab's changes in an in-memory map capped at 1,000 sessions; "Opnieuw beginnen" starts a new session. No 15-minute TTL in the baseline (no personal data on mocks); the TTL of design §4.3.2b is a requirement for when real sources are connected. Otherwise stateless; every result carries its trace, and regression tests prove that replay gives the same result. |
| D10 | Name and hosting           | Repository `open-regels/pa`. Azure Static Web Apps as LVG: `acc` deploys to `acc.pa.open-regels.nl`, `main` (the "stable release", never "production") to `pa.open-regels.nl`. DMN on `operaton.open-regels.nl`.                                                                                                                                                                                                                                                                     |
| D11 | Azure work                 | The builder has the `az` CLI and does the Azure work itself (resources, app settings, deployment tokens), saying what it will create and waiting for the owner's yes. Where something must run on the owner's side, the builder writes a bash script.                                                                                                                                                                                                                                |

### Open points answered, 9 December 2026

| #   | Question                                    | Answer (owner)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| O1  | Peildatum of the mock data                  | Every source item has peildatum **31 August 2026**. AOW and both pensions pay their holiday allowance in May (D13); the lijfrente pays monthly. Amounts per source are rounded so screen 4 shows exactly € 38.000 received and € 17.000 still expected, as wireframe 04.                                                                                                                                                                                                                                                                                                                                                                                                 |
| O2  | Withheld LH and Zvw, provisional assessment | Each mock payer withholds as it would in isolation, on its own payment only: the first-bracket AOW rate on its own gross, minus the full AHK and OK where its loonheffingskorting is on, never below zero; Zvw at the official 2026 rate on its own gross. Each payer also delivers what it expects to withhold for the rest of the year (erratum E10). **No provisional assessment**, delivered explicitly as "none".                                                                                                                                                                                                                                                   |
| O3  | Where deduplication lives                   | **In the DMN, as part of F09.** It keeps one record per payer id and overlapping period, and outputs the dropped records with the reason, for the trace. No baseline scenario has a double delivery; T09 gets a DMN-level test.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| O4  | Bram's lijfrente                            | **Not in the mock from the start**: no source delivers it, as in reality. Screen 2 asks for it (label AANVULLEN); Bram adds it himself, it is marked "door u opgegeven", and its loonheffingskorting status is what he answers (Ja, Nee or Weet ik niet; the walkthrough enters Nee). Settles E7.                                                                                                                                                                                                                                                                                                                                                                        |
| O5  | Scenario B's payer                          | **SVB by default**, as the design names it; the citizen may pick any payer the API returns as choosable. No "best payer" advice in the baseline; if wanted later, it becomes a DMN output.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| O6  | Scenario C                                  | The provisional assessment equals scenario A's expected balance, spread in equal monthly terms over the months left after the peildatum (September to December: 4 terms), computed in the DMN. No amount when nothing is due or under NIET_BEREKENBAAR. The screen says the Belastingdienst sets the real amount and terms.                                                                                                                                                                                                                                                                                                                                              |
| O7  | LVG's feedback button                       | **Left out** of the baseline. A follow-up issue records it for later, once a target (GitLab or GitHub issues) is chosen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| O8  | Repository, branches, protection, DNS       | The builder created `open-regels/pa` (public) and, with the owner's one-time go-ahead, pushed a bootstrap commit as `acc` and `main`; `acc` is the default branch. Rulesets "acc supply-chain gate" and "main promotion gate" mirror LVG's (pull request with merge commits, no force push, no deletion); required checks are added in the CI part, after each has reported once. DNS: the zone `open-regels.nl` is in Azure DNS (subscription "Platform Regelbeheer 2025 - C1427", resource group `RG_PlatformRegelbeheer2025`); the builder adds the two CNAMEs in the last part after the owner's yes, or writes `scripts/dns-pa.sh` if it may not write to the zone. |
| O9  | Who deploys the DMN to the public Operaton  | **The same split as LVG.** The builder deploys and evaluates on local Operaton; the owner deploys to `operaton.open-regels.nl` with `scripts/deploy-dmn-public.sh` (idempotent, changed files only, `--dry-run`, no secrets), in the DMN part, before the front-end parts.                                                                                                                                                                                                                                                                                                                                                                                               |

### How it gets built, 9 December 2026

| Topic                     | Decision (owner)                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intermediate results      | **One DRD with one entry decision**, `pa_prognose_2026`, whose result is a FEEL context holding every sub-decision's output for scenarios A, B and C. One Operaton call per forecast. The first DMN task proves on Operaton 2.1.5 that a list of income sources goes in and a context comes out; if it does not, the owner is asked again.                                                        |
| Where DMN-level tests run | **Against a real Operaton everywhere**: locally against `localhost:8081`, in CI against an Operaton container pinned by digest at the public engine's version.                                                                                                                                                                                                                                    |
| DMN validation            | **Every DMN deployment is preceded by validation with the Linked Data Explorer's `POST /v1/dmns/validate`**, running on `localhost:3001` (owner, 10 December 2026). See "Rule engine", "Validation before deployment".                                                                                                                                                                            |
| Rounding                  | **The DMN rounds each component it reports to cents, half up** (tax and premiums, each credit, each withholding, Zvw due, each simulated monthly withholding); every total is the sum of its rounded components, so a breakdown always adds up. A deviation from the handoff's "round only for display" (§5.3), agreed after the builder check. The rule stays `te bevestigen` (open question 4). |

Rejected: evaluating each decision separately from the API (about 36 calls per screen against
the public engine, and the API would hold the order of the rules); DMN tests only through a
local script (CI would not check the rules); a JavaScript FEEL interpreter (a different engine
from the one in use).

### The builder's calls in this spec

Not asked, because a sensible builder could settle them without changing what the owner
decided. Each is open to the owner's correction in review.

- Screen 1 is two routes, `/` (start) and `/situatie` (the personal situation), so each has
  one H1. The journey overview (wireframe 00) shows them as two steps.
- Bram has a fiscal partner, so the AOK does not apply to him, which matches T01's expected
  credits (AHK and OK only). His birth date is 12 May 1958; AOW since 12 May 2025.
- The parameter set lives inside the DMN, as a decision `parameters_2026`, with its id and
  `bevestigd` flag. The BEREKEND-path test deploys a test copy of the model in which only
  `bevestigd` is true; the deployed model cannot be switched.
- "Inkomsten bevestigen" on screen 2 is recorded in the tab's sandbox. Until the citizen has
  confirmed that the list is complete, F12 gives at most INDICATIEF, with the reason. This is
  how the design's "compleetheidsvraag" (§9.1) reaches the status.
- Scenario B's effect on withholding starts after the peildatum: the DMN simulates each
  payer's withholding for September to December with and without its loonheffingskorting.
- The allowed actions on screen 8 are a DMN output (codes); the API maps each code to its text
  and link from `api/src/mock/teksten.js`.
- The `berekeningId` is derived from the inputs, the decision version and the parameter set
  id (a hash), so the same inputs give the same id and a replay can be compared on it.
- Under NIET_BEREKENBAAR, no calculated amount appears on screens 4 to 8. Amounts that a
  source delivered stay visible on screen 2, where a missing one shows as `Ontbreekt`.
- F12's "missing D14 or D15 gives NIET_BEREKENBAAR" applies to sources a payer delivers
  (`herkomst: BRON`). For a self-declared source the citizen enters the withholding to the
  peildatum; F09 estimates the rest of the year, and that estimate is an assumption and a reason
  for INDICATIEF, not a missing item.
- Scenario B simulates September to December from each payer's `nog verwacht`, divided by the
  months left after the peildatum.
- A payer whose loonheffingskorting status is `ONBEKEND` is choosable in scenario B, but the
  DMN counts no effect for it, with the reason `Bij [naam] weten we niet of de korting nu
aanstaat. Het effect daar is niet meegerekend.` In `lhk-onbekend` the mock payer withholds
  as if its credit is on; it only fails to report the status.
- Scenario C's last term absorbs the rounding: terms of `round(saldo / termijnen)`, the last one
  the remainder.

## Goals

- All eight screens, end to end, for `bram` on mock data, on `acc.pa.open-regels.nl`.
- The statuses of the four scenarios as in "Scenarios", with no amount under NIET_BEREKENBAAR.
- F01 to F12 for 2026 computed by the DMN on Operaton, tested at DMN level with the golden
  values, the BEREKEND path and T09, T10 and T12.
- A trace with every forecast, and a regression test that replays a stored trace.
- LVG's quality bar: contract first, strict CSP, WCAG 2.2 AA, axe in every test, supply-chain
  gates, previews per pull request.

## Non-goals

- Real DigiD or any other login, real source connections, a wallet, bank or insurer feeds.
- Mutations at payers or the Belastingdienst (P2).
- Box 2 and 3, deductions and business income beyond what the scenarios need (P2).
- A chatbot, voice, WASM or on-device execution (P2, design §9.6).
- The 15-minute TTL (D9).
- LVG's Wonen pages, consent flow, "Wonen" copy and feedback button (O7).
- Scenarios T03, T04, T06, T07 and T11 as end-to-end scenarios.

## Anti-goals

The baseline fails, even when every check passes, if:

- a page shows an amount, status or action that the API did not deliver (business logic in
  `src/`), or the API decides something the DMN should (a fallback rule);
- a missing value is treated as zero or as "nee";
- NIET_BEREKENBAAR shows a calculated amount anywhere;
- a scenario is presented as a change in the citizen's real situation, or as lowering the
  annual tax when it only changes withholding;
- a forecast cannot be reproduced from its trace;
- personal data (a BSN, an address) reaches a URL, a log or browser storage.

## Rules the code must keep

From the handoff, section 4, and LVG's `CLAUDE.md`. Repeated in the repository's `CLAUDE.md`.

- **No business logic in `src/`**: no rates, thresholds, credits, rounding rules, date
  comparisons, status derivations or choice of actions. `src/lib/format.ts` only formats with
  `Intl` in `nl-NL`.
- **The DMN decides, the API does not decide around it.** The status (F12) and the
  multiple-LHK signal (F11) are DMN outputs.
- **Contract first**, `src/api/schemas.ts` follows, `npm run lint:contract` passes, version
  policy as LVG's `api/README.md`.
- **Layers**: only `src/api/` fetches and validates with zod; pages get data from loaders;
  features and components take data and text as props; browser storage is never read while
  rendering.
- **Strict CSP**: no `style` attributes or inline scripts; LUX's runtime styles go through the
  LUX CSS plugin.
- **Errors** are `application/problem+json` with `burgerActie`.
- **Operaton only from `api/`**; no Operaton URL or credentials in `dist/`.
- **Privacy**: no BSN, address or other personal data in URLs, logs or browser storage.
- **Missing is never zero.**
- **Scenarios are simulation only.**
- **No generative AI** produces amounts or legal outcomes.
- **WCAG 2.2 AA** as LVG.

## Information architecture

```
/                                  1a  Start
/situatie                          1b  Uw persoonlijke situatie
/inkomsten                         2   Deze inkomsten hebben we gevonden
/inkomsten/toevoegen               2b  Inkomsten toevoegen
/loonheffingskorting               3   Controleer uw loonheffingskorting
/loonheffingskorting/:bronId       3b  Loonheffingskorting opgeven
/inkomen                           4   Uw verwachte inkomen
/prognose                          5   Uw belastingprognose
/uitleg                            6   Uw belasting uitgelegd
/uitleg/gegevens-en-regels         6b  Gebruikte gegevens en regels
/scenarios                         7   Wat gebeurt er als u uw situatie aanpast?
/volgende-stap                     8   Uw volgende stap
/account                               Mijn account
*                                      Deze pagina bestaat niet
```

`bronId` is an opaque id (`b-…`), never a payer's loonheffingennummer. Scenario B's payer is
the query parameter `?instantie=<bronId>` on `/scenarios`.

The step pages 1b to 8 show `Stap [n] van 8: [stapnaam]` above the H1 and a `‹ Vorige stap`
link, after wireframe 00:

| Step | Name in the indicator                | Route                  |
| ---- | ------------------------------------ | ---------------------- |
| 1    | Persoonlijke situatie                | `/situatie`            |
| 2    | Inkomstenbronnen                     | `/inkomsten`           |
| 3    | Inkomsten en inhoudingen controleren | `/loonheffingskorting` |
| 4    | Jaarprognose                         | `/inkomen`             |
| 5    | Belastingprognose                    | `/prognose`            |
| 6    | Uitleg berekening                    | `/uitleg`              |
| 7    | Scenario's                           | `/scenarios`           |
| 8    | Vervolgstappen                       | `/volgende-stap`       |

Wireframe 00 counts "Start en uitleg" as step 1 and "Persoonlijke situatie" as step 2, and
puts scenarios and next steps in one step. The indicator follows the eight screens instead
(erratum E8): the start page has no indicator, and screen 7 and 8 are steps 7 and 8.

## The shell

D2: an own shell after the wireframes, in `src/shell/`. Pages, features and components never
import from it (a lint rule, as LVG's frame rule).

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Proefomgeving · voorbeeldgegevens [Scenario ▾] [Opnieuw beginnen] v2026… │  test band
├──────────────────────────────────────────────────────────────────────────┤
│ Persoonlijke Assistent                                      Mijn account │  header
├──────────────────────────────────────────────────────────────────────────┤
│ Stap 2 van 8: Inkomstenbronnen                                           │
│ ‹ Vorige stap                                                            │
│ # Deze inkomsten hebben we gevonden                                      │  page
│ …                                                                        │
├──────────────────────────────────────────────────────────────────────────┤
│ Persoonlijke Assistent · proefversie · Over deze proefversie             │  footer
└──────────────────────────────────────────────────────────────────────────┘
```

- **Skip link** `Naar de inhoud`, first in the tab order.
- **Test band** (yellow, as LVG's), on every site, one row (the wireframe abbreviates it to fit
  the frame) that wraps on narrow screens. Left: `Proefomgeving · voorbeeldgegevens`, then the
  scenario switch. Right: `Opnieuw beginnen`, then the build line
  (`v<version> · build <sha> · #<run>`, or `lokale build`). `Opnieuw beginnen`
  starts a new sandbox session for the tab (D9) and goes to `/`. The scenario switch
  (`Scenario:` select with `Loonheffingskorting bij meer instanties`, `Loonheffingskorting bij één instantie`,
  `Loonheffingskorting onbekend`, `Loonheffing ontbreekt`) shows only in builds with
  `VITE_SCENARIOS=aan` (acc, previews, local); a change goes to `/`. The stable release has no
  switch and its API ignores the scenario header.
- **Header**: `Persoonlijke Assistent` links to `/`; `Mijn account` links to `/account`.
- **Footer**: `Persoonlijke Assistent · proefversie`; the link `Over deze proefversie` goes to
  `/account`, which explains the sandbox.
- **Mijn account** (`/account`): H1 `Mijn account`. `In deze proefversie logt u niet in. U ziet
de gegevens van een voorbeeldpersoon, niet uw eigen gegevens. Wat u invult, bewaren we
alleen zolang dit tabblad open is. Met Opnieuw beginnen wist u alles wat u hebt ingevuld.`

## Shared patterns

As LVG: LUX components where one exists, local components in `src/components/` with SCSS
modules on `--lux-*` tokens otherwise.

| Pattern        | Use                                                                                                                                                                      | Component                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Page title     | H1, takes focus after navigation                                                                                                                                         | `PageTitle`                                        |
| Step indicator | `Stap [n] van 8: [naam]` and `‹ Vorige stap`; `Volgende stap ›` right-aligned on that row, only where the page's forward button is plain navigation, to the same address | `StapIndicator`                                    |
| Content card   | White card, light shadow, rounded corners (the wireframes' panels)                                                                                                       | `ContentCard`                                      |
| Source card    | One income source: title, amount, label, details                                                                                                                         | `BronKaart`                                        |
| Status label   | Small rounded tag with the status as text (`ACTUEEL`, `AANVULLEN`, `JA`, `INDICATIEF` …)                                                                                 | `StatusLabel`; colour plus text, never colour only |
| Data list      | Label and value, with source and peildatum                                                                                                                               | `DataList`                                         |
| Table          | Breakdowns and the trace, with a `caption`                                                                                                                               | `Tabel`                                            |
| Progress bar   | Received and still expected on screen 4: a native `<meter>` with `value` and `max` from the API; the amount is always in text                                            | `Voortgang`                                        |
| Alert          | `info`, `waarschuwing`, `fout` boxes (the wireframes' sand-coloured "Aandachtspunt")                                                                                     | `Melding`                                          |
| Button link    | A link that looks like a button                                                                                                                                          | `KnopLink`                                         |
| Forms          | Radio groups, text and amount fields, with errors from the API                                                                                                           | LUX form fields                                    |
| Loading        | `Gegevens laden…` with `aria-busy`                                                                                                                                       | `LoadState`                                        |
| Error          | The API's `title` and `burgerActie`, and `Probeer opnieuw`                                                                                                               | `ErrorState`                                       |

The wireframes' light-blue side notes ("Profielgegevens", "Vervolgvragen" …) are design
notes, not content, and are not built.

## Page designs

Dutch copy is given as it appears. `[…]` marks values from the API. Texts that carry a rule
outcome (status reasons, signals, explanations, actions) come from the API
(`api/src/mock/teksten.js`); static page copy is in the page. All copy is mock copy in B1, not
reviewed by the design team or the Belastingdienst (open question 1).

### 1a. Start (`/`)

From wireframe 01. No API call.

- H1 `Krijg inzicht in uw belasting over 2026`
- `We brengen uw inkomsten en inhoudingen samen en maken een persoonlijke schatting.`
- Card `Wat kunt u verwachten?`, a list: `Inzicht in uw inkomsten` · `Een schatting van uw
belasting` · `Of u misschien moet bijbetalen` · `Wat u daarna kunt doen`.
- Card `Voor wie is dit?`: `Voor mensen die het hele jaar 2026 de AOW-leeftijd hebben, in
Nederland wonen en inkomsten hebben uit AOW, pensioen of lijfrente.`
- Card `Goed om te weten`, a list: `Dit is een schatting. Het is geen aanslag van de
Belastingdienst.` · `We veranderen niets bij uw uitkeringsinstanties of bij de
Belastingdienst.` · `In deze proefversie ziet u voorbeeldgegevens, niet uw eigen gegevens.`
- Button `Start mijn overzicht` → `/situatie`.
- Small print `Indicatieve prognose, geen definitieve belastingaanslag.`

### 1b. Uw persoonlijke situatie (`/situatie`)

From wireframe 01 and design §5.1 step 2. Data: `GET /situatie`. Rules F01, F02.

- H1 `Uw persoonlijke situatie`
- `Deze gegevens bepalen hoe we uw belasting berekenen. We hebben ze opgehaald bij de
organisaties die ze bijhouden.`
- Data list, each row with `Bron: [bron] · peildatum [datum]` under the value:

  | Label                        | Bram                    | Source          |
  | ---------------------------- | ----------------------- | --------------- |
  | `Geboortedatum`              | `12 mei 1958`           | BRP             |
  | `AOW`                        | `Ja, sinds 12 mei 2025` | SVB             |
  | `Fiscale partner`            | `Ja`                    | Belastingdienst |
  | `Woonland voor de belasting` | `Nederland`             | Belastingdienst |

- Card `Wat betekent dit voor de berekening?` with the API's texts, one paragraph per rule:
  - F01: `U valt binnen deze berekening. U woont in Nederland en u hebt inkomsten uit AOW,
pensioen of lijfrente.`
  - F02: `U hebt het hele jaar 2026 de AOW-leeftijd. Daarom betaalt u een lager tarief in de
eerste belastingschijf. Die schijf loopt voor u tot € 38.883.`
- `Klopt een gegeven niet? Neem dan contact op met de organisatie die het bijhoudt. Wij kunnen
het niet voor u veranderen.`
- Button `Naar uw inkomsten` → `/inkomsten`.

Outside scope (F01 says no; not in a baseline scenario, covered by API and DMN tests): a
`waarschuwing` with the API's reason, for example `U woont volgens de Belastingdienst niet in
Nederland. Dan kunnen we uw belasting hier niet berekenen.`, and the action
`Vraag de Belastingdienst om advies` instead of the button.

### 2. Deze inkomsten hebben we gevonden (`/inkomsten`)

From wireframe 02. Data: `GET /inkomsten`. Rule F03.

- H1 `Deze inkomsten hebben we gevonden`
- Subtitle `Belastingjaar 2026 · bedragen zijn voorbeelden`
- One source card per income source, in the API's order:

  ```
  ┌──────────────────────────────────────────────────────────────┐
  │ AOW — SVB                                € 12.000  [ACTUEEL]  │
  │ Al ontvangen tot en met 31 augustus 2026: € 8.300            │
  │ Nog verwacht: € 3.700                                        │
  │ Bron: UWV Polisadministratie · peildatum 31 augustus 2026    │
  └──────────────────────────────────────────────────────────────┘
  ```

  The amount is the expected gross for all of 2026. The label is the API's
  `validatiestatus`: `ACTUEEL` (complete source data at the peildatum), `ONVOLLEDIG` (a
  required item is missing; the card names it: `Ingehouden loonheffing ontbreekt.`),
  `DOOR U OPGEGEVEN` (self-declared).

- Card `Krijgt u nog een andere uitkering, bijvoorbeeld een lijfrente?` with label
  `AANVULLEN`: `Een lijfrente van een bank of verzekeraar staat niet in de gegevens die wij
kunnen ophalen. Vul hem zelf aan. Dan klopt de berekening beter.` Button
  `Inkomsten toevoegen` → `/inkomsten/toevoegen`. The API offers this card through the action
  `inkomsten-toevoegen`; after a lijfrente is added the card stays, so a second source can be
  added.
- `Totaal bruto jaarinkomen [totaal]` (Bram: `€ 50.000`, after adding the lijfrente
  `€ 55.000`).
- `Zijn dit al uw inkomsten over 2026?` and button `Inkomsten bevestigen` → `POST
/inkomsten/bevestiging`, then `/loonheffingskorting`. Once confirmed, the page says
  `U hebt bevestigd dat dit al uw inkomsten zijn.` and the button reads `Verder`.

### 2b. Inkomsten toevoegen (`/inkomsten/toevoegen`)

Not in the wireframes; from design §4.3.4 and O4. `POST /inkomsten`.

- H1 `Inkomsten toevoegen`
- `Vul de gegevens in van uw lijfrente. U vindt ze op uw uitkeringsspecificatie of
jaaropgaaf. We gebruiken ze alleen in deze berekening en geven ze aan niemand door.`
- Fields:

  | Label                                                     | Field                           | Walkthrough value       |
  | --------------------------------------------------------- | ------------------------------- | ----------------------- |
  | `Soort inkomsten`                                         | fixed text `Lijfrente`          |                         |
  | `Naam van de uitvoerder`                                  | text                            | `Verzekeraar Zekerheid` |
  | `Bruto bedrag over heel 2026`                             | amount                          | `5000`                  |
  | `Al ontvangen tot en met 31 augustus 2026`                | amount                          | `3350`                  |
  | `Ingehouden loonheffing tot en met 31 augustus 2026`      | amount                          | `598`                   |
  | `Ingehouden bijdrage Zvw tot en met 31 augustus 2026`     | amount                          | `162,48`                |
  | `Wordt bij deze uitkering loonheffingskorting toegepast?` | radio `Ja` `Nee` `Weet ik niet` | `Nee`                   |

- Buttons `Toevoegen` and `Annuleren` (back to `/inkomsten`).
- Errors come from the API (`400` with a `fouten` list per field), shown at each field and in
  a summary above the form: `Vul het bruto bedrag in.`, `Het ontvangen bedrag kan niet hoger
zijn dan het bedrag over heel 2026.`, `Vul een bedrag in euro's in, bijvoorbeeld 5000 of
5000,50.`
- On success: back to `/inkomsten`, with a `info` alert `De lijfrente is toegevoegd.`

### 3. Controleer uw loonheffingskorting (`/loonheffingskorting`)

From wireframe 03. Data: `GET /loonheffingskorting`. Rule F11.

- H1 `Controleer uw loonheffingskorting`
- `Wordt de loonheffingskorting bij deze instanties toegepast?`
- One row per income source: `SVB — AOW`, the status label (`JA`, `NEE`, `ONBEKEND`), and
  under it the origin: `Volgens SVB · peildatum 31 augustus 2026` or `Door u opgegeven`. A
  row with `ONBEKEND` says `We weten niet of de korting hier aanstaat. We tellen dit niet als
nee.` Every row has a link `Wijzigen` (or `Opgeven` for `ONBEKEND`) →
  `/loonheffingskorting/:bronId`.
- When F11 gives the signal, a `waarschuwing` with the API's text: `Aandachtspunt: de
loonheffingskorting staat bij [n] instanties aan. Dat mag maar bij één instantie. Daardoor
wordt er waarschijnlijk te weinig belasting ingehouden.` With an `ONBEKEND` row, the API
  adds: `Bij [naam] weten we het niet. Misschien staat de korting daar ook aan.`
- `Wij veranderen niets bij de instanties. Wilt u de korting ergens uitzetten? Dat ziet u in
de laatste stap.`
- Button `Klopt, ga verder` → `/inkomen`.

### 3b. Loonheffingskorting opgeven (`/loonheffingskorting/:bronId`)

`PUT /loonheffingskorting/{bronId}`.

- H1 `Loonheffingskorting bij [naam]`
- Radio group `Wordt bij [naam] loonheffingskorting toegepast?` with `Ja`, `Nee`,
  `Weet ik niet`, preselected with the current status.
- `U vindt dit op uw uitkeringsspecificatie, of u kunt het vragen aan [naam]. Wat u hier
invult, telt in de berekening als door u opgegeven.`
- Buttons `Opslaan` and `Annuleren`. Back to `/loonheffingskorting`.

### 4. Uw verwachte inkomen (`/inkomen`)

From wireframe 04. Data: `GET /prognoses/2026` (section `inkomen`). Rule F04.

- H1 `Uw verwachte inkomen`
- `Verwacht bruto inkomen heel 2026`, then the amount large: `€ 55.000`.
- `Al ontvangen (tot en met 31 augustus 2026)` `€ 38.000` with a `<meter value=38000
max=55000>`; `Nog verwacht` `€ 17.000` with its meter. The wireframe's `Gerealiseerd` is
  written as `Al ontvangen` for B1.
- Table, caption `Inkomen per bron`: columns `Bron`, `Al ontvangen`, `Nog verwacht`,
  `Heel 2026`; one row per source and a total row.
- `Uw verzamelinkomen over 2026 is naar verwachting [verzamelinkomen]. Daarover berekenen we
de heffingskortingen.` With an info button: `Uw verzamelinkomen is niet altijd gelijk aan
uw bruto inkomen. Aftrekposten en inkomen uit sparen en beleggen tellen ook mee.`
- Info box `Deze prognose hangt af van de peildatum, hoe actueel de bronnen zijn en wat er
nog verandert in 2026.`
- Button `Naar uw belastingprognose` → `/prognose`.
- Under NIET_BEREKENBAAR: no total and no verzamelinkomen; the table shows what the sources
  delivered, and a `waarschuwing` with the API's missing items (as screen 5).

### 5. Uw belastingprognose (`/prognose`)

From wireframe 05 and the status slide. Data: `GET /prognoses/2026`. Rules F05–F10, F12.

**BEREKEND or INDICATIEF:**

- H1 `Uw belastingprognose`
- Card: `Geschat te betalen bij de jaarafrekening` (or `Geschat terug te krijgen bij de
jaarafrekening`, or `U hoeft naar verwachting niets bij te betalen`, from the API's
  `saldo.soort`), the amount large, and the status label `BEREKEND` or `INDICATIEF` with its
  text: `Berekend: we hebben genoeg gegevens en gecontroleerde regels.` /
  `Indicatief: een schatting met onzekerheid.`
- Under INDICATIEF, a `info` box `Waarom is dit een schatting?` with the API's reasons, for
  Bram:
  - `De bedragen en percentages voor 2026 moet de Belastingdienst nog bevestigen.`
  - `U hebt de lijfrente zelf opgegeven. Die gegevens komen niet van de uitvoerder.`
- Table, caption `Opbouw van het verwachte saldo`:

  | Row                              | Bram (A)       |
  | -------------------------------- | -------------- |
  | `Verwachte belasting en premies` | `€ 12.994,16`  |
  | `Heffingskortingen`              | `− € 1.466,12` |
  | `Verwachte bijdrage Zvw`         | `€ 2.667,50`   |
  | `Ingehouden loonheffing en Zvw`  | `− € 3.560,05` |
  | `Voorlopige aanslag betaald`     | `€ 0,00`       |
  | `Verwacht saldo`                 | `€ 10.635,49`  |

- When F11 gives the signal, the API's text: `De loonheffingskorting staat bij [n]
instanties aan. Daardoor is er dit jaar te weinig ingehouden.`
- Buttons `Bekijk berekening` → `/uitleg` and `Vergelijk wat u kunt doen` → `/scenarios`.

**NIET_BEREKENBAAR:**

- H1 `Uw belastingprognose`
- Card `We kunnen uw belasting nu niet berekenen` with the status label `NIET BEREKENBAAR`.
  No amount, no breakdown table.
- `Wat ontbreekt er?`, the API's list, for `lh-ontbreekt`: `Metabo BV heeft niet doorgegeven
hoeveel loonheffing is ingehouden.`
- `Wat kunt u doen?`, the API's actions, each with its title; for `lh-ontbreekt` among them: `Vraag Metabo BV om een uitkeringsspecificatie. Daar
staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.`
- Buttons `Bekijk berekening` → `/uitleg` and `Vergelijk wat u kunt doen` → `/scenarios`, as when the forecast can be calculated: every status follows the same route, 5 → 6 → 7 → 8, and screens 6 and 7 explain without amounts.

### 6. Uw belasting uitgelegd (`/uitleg`)

From wireframe 06. Data: `GET /prognoses/2026` (section `uitleg`).

- H1 `Uw belasting uitgelegd`
- Four numbered cards; titles from the wireframe, texts from the API with Bram's figures:
  1. `Inkomsten worden samengevoegd` — `De berekening kijkt naar al uw inkomsten samen: €
55.000 in 2026. Elke instantie ziet alleen haar eigen uitkering.`
  2. `Tarieven werken over het totaal` — `Over de eerste € 38.883 betaalt u 17,85%. Over wat
u daarboven verdient betaalt u 37,56%. Elke instantie rekent alleen met het lage
tarief, omdat zij uw andere inkomsten niet ziet.`
  3. `Heffingskortingen kunnen afnemen` — `Hoe hoger uw inkomen, hoe minder korting u
krijgt. Uw algemene heffingskorting is € 748,82 en uw ouderenkorting € 717,30. De
instanties gaan uit van de volle korting.`
  4. `Voorheffingen worden verrekend` — `Wat de instanties al hebben ingehouden, trekken we af
van wat u moet betalen. Dat is [ingehouden].`
- Button `Gebruikte gegevens en regels` → `/uitleg/gegevens-en-regels`.
- Button `Vergelijk wat u kunt doen` → `/scenarios`.
- Under NIET_BEREKENBAAR: steps 1 to 4 give the rule in general words, without amounts.

### 6b. Gebruikte gegevens en regels (`/uitleg/gegevens-en-regels`)

The trace (section "The trace"), readable. Data: `GET /prognoses/2026` (section `spoor`).

- H1 `Gebruikte gegevens en regels`
- `Hier ziet u precies welke gegevens en regels we hebben gebruikt. Met dezelfde gegevens en
regels komt er altijd hetzelfde uit.`
- Data list `Berekening`: `Kenmerk` [berekeningId], `Belastingjaar` `2026`, `Status`
  [status], `Rekenregels` `pa_prognose_2026, versie [n]`, `Parameters` `2026.1 — nog niet
bevestigd door de Belastingdienst`.
- Table, caption `Gebruikte gegevens`: `Gegeven`, `Waarde`, `Bron`, `Peildatum`, `Soort`
  (`Brongegeven` or `Door u opgegeven`).
- Table, caption `Toegepaste regels`: `Regel` (F01–F12), `Wat de regel doet`, `Uitkomst`,
  `Wettelijke grondslag`.
- Table, caption `Gebruikte bedragen en percentages`: `Parameter`, `Waarde`, `Bron` (a link),
  `Status` (`Uit het ontwerp` or `Te bevestigen`).

### 7. Wat gebeurt er als u uw situatie aanpast? (`/scenarios`)

From wireframe 07 and design §5.3. Data: `GET /prognoses/2026?instantie=<bronId>`. Rules F10,
F11.

- H1 `Wat gebeurt er als u uw situatie aanpast?`
- `Dit is een simulatie. Er verandert niets bij uw instanties of bij de Belastingdienst.`
- Three cards, each with a label:
  - **`A — Huidige situatie`** `REFERENTIE` — `Loonheffingskorting bij meerdere instanties
actief.` (the API's text for the situation) · `Te betalen bij de jaarafrekening: €
[saldo A]`.
  - **`B — Korting bij één instantie`** `SIMULATIE` — `Simuleer inhouding bij één gekozen
instantie.` A form (method `get`, no script needed) with the radio group `Bij welke
instantie houdt u de korting?`, one option per choosable source from the API, SVB
    preselected, and the button `Bereken opnieuw`. Then: `Vanaf september wordt er per maand
€ [extra] meer ingehouden.` · `Te betalen bij de jaarafrekening: € [saldo B]`.
  - **`C — Voorlopige aanslag`** `SIMULATIE` — `Verken periodieke betaling gedurende het
jaar.` · `Voorlopige aanslag: € [saldo A], in [4] termijnen van ongeveer € [termijn]
(september tot en met december).` · `Te betalen bij de jaarafrekening: ongeveer € 0,00.` ·
    `De Belastingdienst bepaalt het echte bedrag en de termijnen.` When nothing is due: `U
hoeft waarschijnlijk niets bij te betalen. Een voorlopige aanslag is dan niet nodig.`
- Fixed `waarschuwing` (design §5.3): `Wijziging in inhouding is niet hetzelfde als lagere
totale jaarbelasting. Uw belasting over 2026 blijft in alle scenario's € [jaarheffing]. Er
verandert alleen wanneer u betaalt.`
- Button `Naar uw volgende stap` → `/volgende-stap`.
- Under NIET_BEREKENBAAR: the three cards with their descriptions, no amounts, and the
  missing items as on screen 5.

### 8. Uw volgende stap (`/volgende-stap`)

From wireframe 08. Data: `GET /prognoses/2026` (section `acties`).

- H1 `Uw volgende stap`
- One card per action the API returns, in its order. For Bram:
  - `Controleer uw loonheffingskorting` — `Uw loonheffingskorting staat bij SVB, Metabo BV
en Recycle Steel BV aan. Laat hem alleen bij één instantie aanstaan. Neem contact op met
de andere instanties en vraag of zij de korting uitzetten.` Link `Meer over de
loonheffingskorting` (Belastingdienst).
  - `Overweeg een voorlopige aanslag` — `Bekijk bij de Belastingdienst of aanvragen of
aanpassen passend is. Dan betaalt u in termijnen in plaats van in één keer.` Link
    `Naar de Belastingdienst`.
  - `Bereken later opnieuw` — `Nieuwe brongegevens kunnen uw prognose veranderen. Kom terug
als u een nieuwe uitkeringsspecificatie krijgt.` Link `Terug naar het begin` → `/` (from the API, contract 1.4.0).
- For `lh-ontbreekt`: `Vraag de ontbrekende gegevens op` with the API's text, and `Bereken
later opnieuw`.
- `De Persoonlijke Assistent verandert zelf niets. U beslist wat u doet.`

### Shared states

- **Loading**: H1 at once; the card shows `Gegevens laden…` with `aria-busy`.
- **Error**: the API's `title` and `burgerActie`, and `Probeer opnieuw`.
- **Operaton unavailable**: `GET /prognoses/2026` answers `503` with `title` `De berekening is
nu niet beschikbaar` and `burgerActie` `Probeer het over een paar minuten opnieuw.`; screens
  1b to 3 still work (they need Operaton only for their rule texts, which then show
  `Deze uitleg is nu niet beschikbaar.`).
- **Unknown route**: H1 `Deze pagina bestaat niet` and `Naar het begin ›`.

## Statuses and their effect

| Status             | Label text         | Screens 4–8 show                                                                                                  |
| ------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `BEREKEND`         | `BEREKEND`         | Forecast, breakdown, scenarios and trace                                                                          |
| `INDICATIEF`       | `INDICATIEF`       | As BEREKEND; screen 5 adds `Waarom is dit een schatting?` with the reasons, the assumptions and the missing items |
| `NIET_BEREKENBAAR` | `NIET BEREKENBAAR` | No calculated amount anywhere; what is missing and what to do; screens 6 and 7 explain without amounts            |

The status, its reasons and the missing items come from the DMN (F12), never from the front
end. Each label has its text; colour only supports it.

## The API

### Principles

As LVG: contract first (`api/openapi.yaml`, OpenAPI 3.0.3, linted against the Dutch API
Design Rules), Dutch field names, an example for every response, `Content-Language: nl`,
`API-Version`, `application/problem+json` with `burgerActie`. Node 22, Azure Functions v4 as
SWA managed functions, a Vite plugin for dev and preview.

Request headers: `X-PA-Sessie` (UUID per tab, D9; honoured everywhere, it says nothing about
the citizen) and `X-PA-Scenario` (honoured only with `PA_SCENARIOS=on`; default `bram`).
Without a valid session, requests share one sandbox (contract tests, `curl`).

### Resources (proposal for the owner's review)

| Method and path                            | Screen | Returns                                                                                                                               |
| ------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/openapi.json`                 | —      | The contract                                                                                                                          |
| `GET /api/v1/situatie`                     | 1b     | `persoon` (birth date, AOW, partner, residence; each with `bron` and `peildatum`), `uitleg` (F01, F02 texts), `binnenScope`, `acties` |
| `GET /api/v1/inkomsten`                    | 2      | `bronnen` (id, type, holder, amounts, peildatum, `validatiestatus`, `herkomst`), `totaalBruto`, `compleetBevestigd`, `acties`         |
| `POST /api/v1/inkomsten`                   | 2b     | Adds a self-declared lijfrente to the tab's sandbox; `201` with the new source; `400` with `fouten` per field                         |
| `POST /api/v1/inkomsten/bevestiging`       | 2      | Records that the citizen confirmed the list is complete; `204`                                                                        |
| `GET /api/v1/loonheffingskorting`          | 3      | Per source: `status` (`JA`, `NEE`, `ONBEKEND`), `herkomst` (`BRON`, `BURGER`), `peildatum`; `signaal` (F11) with its text             |
| `PUT /api/v1/loonheffingskorting/{bronId}` | 3b     | Sets the citizen's answer for one source; `200` with the updated row; `404` for an unknown id                                         |
| `GET /api/v1/prognoses/2026`               | 4–8    | `status`, `inkomen`, `prognose` (absent under NIET_BEREKENBAAR), `uitleg`, `scenarios` A/B/C, `keuzeInstanties`, `acties`, `spoor`    |

`GET /prognoses/2026` takes `instantie` (a `bronId`) for scenario B; without it, the API takes
the default the DMN names (SVB, O5). A year other than 2026 is `404` with
`Voor dit jaar kunnen we nog geen prognose maken.`

Amounts are numbers in euros with two decimals (`bedrag`), as the DMN rounded them (see
"Decisions", Rounding); the API does not round again.

Example: `GET /api/v1/prognoses/2026` for `bram` after adding the lijfrente, abridged.

```json
{
  "belastingjaar": 2026,
  "status": {
    "code": "INDICATIEF",
    "redenen": [
      {
        "code": "PARAMETERS_TE_BEVESTIGEN",
        "tekst": "De bedragen en percentages voor 2026 moet de Belastingdienst nog bevestigen."
      },
      {
        "code": "BURGEROPGAVE",
        "tekst": "U hebt de lijfrente zelf opgegeven. Die gegevens komen niet van de uitvoerder."
      }
    ],
    "ontbrekend": []
  },
  "inkomen": {
    "peildatum": "2026-08-31",
    "totaalBruto": 55000.0,
    "alOntvangen": 38000.0,
    "nogVerwacht": 17000.0,
    "verzamelinkomen": 55000.0,
    "perBron": [
      {
        "bronId": "b-3k9q",
        "naam": "AOW — SVB",
        "alOntvangen": 8300.0,
        "nogVerwacht": 3700.0,
        "heelJaar": 12000.0
      }
    ]
  },
  "prognose": {
    "saldo": { "soort": "BIJBETALEN", "bedrag": 10635.49 },
    "jaarheffing": 11528.04,
    "opbouw": [
      {
        "code": "BELASTING_EN_PREMIES",
        "label": "Verwachte belasting en premies",
        "bedrag": 12994.16
      },
      { "code": "HEFFINGSKORTINGEN", "label": "Heffingskortingen", "bedrag": -1466.12 }
    ],
    "signaal": {
      "meervoudigeLoonheffingskorting": true,
      "tekst": "De loonheffingskorting staat bij 3 instanties aan. Daardoor is er dit jaar te weinig ingehouden."
    }
  },
  "scenarios": [
    {
      "code": "A",
      "soort": "REFERENTIE",
      "titel": "Huidige situatie",
      "saldo": { "soort": "BIJBETALEN", "bedrag": 10635.49 }
    },
    {
      "code": "B",
      "soort": "SIMULATIE",
      "titel": "Korting bij één instantie",
      "instantie": "b-3k9q",
      "extraInhoudingPerMaand": 519.88,
      "saldo": { "soort": "BIJBETALEN", "bedrag": 8555.97 }
    },
    {
      "code": "C",
      "soort": "SIMULATIE",
      "titel": "Voorlopige aanslag",
      "voorlopigeAanslag": 10635.49,
      "termijnen": 4,
      "termijnbedrag": 2658.87,
      "laatsteTermijn": 2658.88,
      "saldo": { "soort": "NIHIL", "bedrag": 0.0 }
    }
  ],
  "keuzeInstanties": [{ "bronId": "b-3k9q", "naam": "SVB", "standaard": true }],
  "acties": [
    {
      "type": "controleer-loonheffingskorting",
      "titel": "Controleer uw loonheffingskorting",
      "tekst": "…",
      "href": "https://www.belastingdienst.nl/…"
    },
    { "type": "bereken-later-opnieuw", "titel": "Bereken later opnieuw", "tekst": "…" }
  ],
  "spoor": { "berekeningId": "pa-2026-5f1c9a0e", "…": "see The trace" }
}
```

The amounts in this example come from the design's formulas and parameter set 2026.1. The
DMN is the source; the spec's figures are checked against it in the DMN part.

### Version policy

As LVG's `api/README.md`: `/api/v1` in the path, semantic `info.version` and `API-Version`;
the baseline ships the contract as it stands at the release (`1.4.0` after Part 6), with the
history in `api/CHANGELOG.md`.

## Mock data

### Sources

One module per mock source in `api/src/sources/`, data in `api/src/mock/scenarios.js`:

| Mock source            | Delivers                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| BRP                    | D02 birth date                                                                                                       |
| SVB                    | D04 AOW status and start date, D21 single-person AOW norm                                                            |
| UWV Polisadministratie | D05–D11, D13–D15 per income relation, plus the expected rest-of-year amounts and withholdings (E10)                  |
| Belastingdienst        | D03 fiscal residence, D20 fiscal partner, D16 (absent: the engine computes it), D17–D19 (delivered as 0), D22 (none) |
| Burgeropgave (sandbox) | A lijfrente the citizen adds; always `herkomst: BURGER`                                                              |

D01 (BSN) never leaves the API and is not in the mock at all; the person has an opaque id.
Payer ids (D09) are fictional loonheffingennummers kept inside the API; the front end sees
only `bronId`s.

### Bram (`bram`, T01, default)

Born 12 May 1958 (D6; the design says 1959, erratum E1); AOW since 12 May 2025; fiscal
partner; residence NL; AOW norm `gehuwd` (no AOK); no provisional assessment; box 2, box 3 and
deductions delivered as 0. Peildatum 31 August 2026 for every source item (O1).

| Source                      | Heel 2026 | Al ontvangen | of which May holiday allowance (D13) | Nog verwacht | LHK | LH withheld to 31-08 | LH expected Sep–Dec |
| --------------------------- | --------- | ------------ | ------------------------------------ | ------------ | --- | -------------------- | ------------------- |
| AOW — SVB                   | 12.000    | 8.300        | 900                                  | 3.700        | JA  | 0,00                 | 0,00                |
| Pensioen — Metabo BV        | 20.000    | 13.850       | 1.550                                | 6.150        | JA  | 0,00                 | 0,00                |
| Pensioen — Recycle Steel BV | 18.000    | 12.500       | 1.500                                | 5.500        | JA  | 0,00                 | 0,00                |
| Lijfrente (added by Bram)   | 5.000     | 3.350        | —                                    | 1.650        | NEE | 598,00               | (DMN, see F09)      |
| **Total**                   | 55.000    | 38.000       |                                      | 17.000       |     |                      |                     |

How the withholdings follow O2: each payer applies the first-bracket AOW rate (17,85 %) to its
own gross and, with its loonheffingskorting on, deducts the full AHK (€ 1.556) and OK
(€ 2.067), never below zero: SVB 2.142 − 3.623, Metabo 3.570 − 3.623, Recycle Steel 3.213 −
3.623 all give € 0. The lijfrente's provider withholds € 892,50 a year (5.000 × 17,85 %, no
credit), € 598,00 of it by 31 August. Bram enters that € 598,00; F09 estimates € 294,54 for the
rest of the year from it (598 × 1.650 / 3.350).
The regular monthly amounts are `nog verwacht` ÷ 4 (AOW € 925, Metabo € 1.537,50, Recycle
Steel € 1.375); the holiday allowance is what the realised amount adds above eight of them.
Zvw withheld per source: the official 2026 rate for withheld contributions on
its own gross (see "Parameter set 2026.1"), split over the same periods.

Before Bram adds the lijfrente, the total is € 50.000 (€ 34.650 received, € 15.350 expected).

Expected outcome (scenario A, design formulas): verzamelinkomen € 55.000; tax and premiums
38.883 × 17,85 % + 16.117 × 37,56 % = € 12.994,16; AHK € 748,82; OK € 717,30; due after credits
€ 11.528,04; LH withheld € 892,54 for the year (€ 598,00 entered, € 294,54 estimated); Zvw
€ 2.667,50 due and € 2.667,51 withheld (the lijfrente's estimate rounds up a cent); balance
**€ 10.635,49** to pay; status INDICATIEF
(parameters to be confirmed, a self-declared source); multiple-LHK signal with count 3.

Scenario B (LHK only at SVB): from September, Metabo withholds 17,85 % of its monthly € 1.537,50
(€ 274,44) and Recycle Steel of € 1.375 (€ 245,44): € 519,88 a month more, € 2.079,52 over four
months; balance **€ 8.555,97**. Scenario C: € 10.635,49 in 3 terms of € 2.658,87 and a last term
of € 2.658,88; € 0 left.

### `lhk-een` (T02)

AOW — SVB 12.000 (LHK JA), Pensioen — Metabo BV 23.000 (NEE), Pensioen — Recycle Steel BV
20.000 (NEE); same person data; no lijfrente asked for (the AANVULLEN card still shows). No
multiple-LHK signal; withholding SVB € 0, Metabo € 4.105,50, Recycle Steel € 3.570,00; due
€ 11.528,04; balance **€ 3.852,54** to pay. Status INDICATIEF (parameters).

### `lhk-onbekend` (T05)

As `bram` without the lijfrente, but Recycle Steel's loonheffingskorting status is not
delivered (`ONBEKEND`). Status INDICATIEF with the reason `Bij Recycle Steel BV weten we niet
of de loonheffingskorting aanstaat.`; the signal counts 2 (JA at SVB and Metabo) and names the
unknown one; ONBEKEND is never counted as NEE.

### `lh-ontbreekt` (T08)

As `bram` without the lijfrente, but Metabo's withheld loonheffing (D14) is not delivered.
Screen 2 shows Metabo `ONVOLLEDIG`; status NIET_BEREKENBAAR with the missing item; no amount on
screens 4 to 8.

### The sandbox

Per tab and scenario, in memory, at most 1.000 sessions (the oldest is dropped), as LVG's Task
30a: the added lijfrente, the confirmation of completeness and the citizen's LHK answers.
`Opnieuw beginnen` starts a new session.

## Rule engine

### The model

One DMN file, `dmn/pa_prognose_2026.dmn`, one DRD. The entry decision `pa_prognose_2026`
requires the decisions below and returns a context with each decision's result for scenarios
A, B and C, the status and the allowed actions. Inputs (one context each):

| Input     | Content                                                                                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `persoon` | `geboortedatum`, `aowIngangsdatum`, `fiscaleWoonplaats`, `fiscalePartner`, `aowNormAlleenstaande` (each may be null)                                                                                                                                                |
| `bronnen` | List of income relations: `bronId`, `inhoudingsplichtigeId`, `type`, `ingangsdatum`, `einddatum`, `lhkStatus`, `brutoGerealiseerd`, `brutoVerwacht`, `bijzondereUitkeringen`, `ingehoudenLh`, `ingehoudenZvw`, `verwachtLh`, `verwachtZvw`, `herkomst`, `peildatum` |
| `aanslag` | `box2`, `box3`, `aftrekposten`, `voorlopigeAanslag` (each may be null)                                                                                                                                                                                              |
| `context` | `belastingjaar`, `peildatum`, `compleetBevestigd`, `scenarioBInstantie`                                                                                                                                                                                             |

### Decisions

| Rule | Decision key                      | Inputs                             | Outputs                                                                                                                   |
| ---- | --------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| —    | `parameters_2026`                 | —                                  | The parameter set as a context: id `2026.1`, `bevestigd`, every value below                                               |
| F01  | `belastingplicht_en_scope`        | D03, D06 per source                | `binnenScope`, `reden`                                                                                                    |
| F02  | `tariefgroep`                     | D02, D04, belastingjaar            | `aowHeelJaar`, `eersteSchijfGrens`, `tariefgroep`                                                                         |
| F03  | `kwalificatie_inkomstenbronnen`   | D06 per source                     | per source `box`, `arbeidsinkomen` (true only for LOON)                                                                   |
| F09  | `voorheffingen`                   | D05, D09, D14, D15, periods        | `bronnenNaOntdubbeling`, `vervallen` (with reason), `totaalLh`, `totaalZvw` per scenario                                  |
| F04  | `belastbaar_inkomen`              | D11, D12, D13, D17–D19, F03, F09   | `belastbaarInkomenBox1`, `verzamelinkomen`, `bijdrageInkomenZvw`                                                          |
| F05  | `belasting_box1`                  | F02, F04                           | `belastingEnPremies`, split `belastingdeel` / `premiedeel`                                                                |
| F06  | `algemene_heffingskorting`        | F04, F02                           | `nominaal`                                                                                                                |
| F07  | `ouderenkorting`                  | F04, F02                           | `nominaal`                                                                                                                |
| F08  | `alleenstaandeouderenkorting`     | D21, F02                           | `nominaal` (540 only when D21 from SVB is true)                                                                           |
| —    | `arbeidskorting`                  | F03, arbeidsinkomen                | `nominaal` (four bands, design §3.5; 0 without arbeidsinkomen)                                                            |
| —    | `toepasbare_heffingskortingen`    | F05–F08, arbeidskorting            | `nominaal`, `toepasbaar` (per tax and premium part, never more than that part's tax), design §3.6                         |
| —    | `bijdrage_zvw`                    | F04                                | `verschuldigd` (rate × min(bijdrage-inkomen, maximum))                                                                    |
| F10  | `verwacht_saldo`                  | F05–F09, Zvw, D22, scenario        | per scenario: `jaarheffing`, `ingehouden`, `saldo`, `soort`; B: `extraInhoudingPerMaand`; C: `termijnen`, `termijnbedrag` |
| F11  | `meervoudige_loonheffingskorting` | D10 per source                     | `aantalJa`, `onbekend` (list), `signaal` (aantalJa > 1)                                                                   |
| F12  | `berekeningsstatus`               | completeness, herkomst, parameters | `status`, `redenen` (codes), `ontbrekend` (codes with `bronId`)                                                           |
| —    | `acties`                          | F10, F11, F12                      | ordered action codes                                                                                                      |

F12, following D8:

1. `NIET_BEREKENBAAR` when F01 says out of scope, or any source with `herkomst: BRON` lacks
   D14 or D15 (their realised or expected part), or a self-declared source lacks its realised
   withholding, or a required item of D02–D07, D09–D12 is missing.
2. Otherwise `INDICATIEF` when the parameter set is not `bevestigd`, any source is
   `herkomst: BURGER` (F09 then also estimates its expected withholding), any D10 is `ONBEKEND`, D17–D19 or D22 are missing, or the citizen has
   not confirmed that the income list is complete.
3. Otherwise `BEREKEND`.

F09's deduplication (O3): two records with the same `inhoudingsplichtigeId` and type and an
overlapping period are one; the record from the UWV Polisadministratie is kept. For a
self-declared source without expected withholdings, F09 estimates them as the realised
withholding scaled by expected over realised income, and lists that as an assumption.

Each rule has a fixed explanation text in B1 and a legal reference, keyed by rule in
`api/src/mock/teksten.js`; the DMN returns codes and amounts, the API adds the texts.

### Parameter set 2026.1

`bevestigd: false`. Values from the design are used as written (D7); the others come from the
Belastingdienst's 2026 tables (D5), each with its URL and the date it was read, flagged
`te_bevestigen`.

All read on 9 December 2026. Sources:

- **FO**: the functional design v0.2, §2.1, §3.2–§3.5.
- **BD-box1**: belastingdienst.nl, "Box 1" (`…/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1`).
- **BD-cijfers**: Cijferbijlage loonheffingen 2026, Uitgave 3, 3 March 2026, table 1 and tables 2a/2b (`https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2026-lh2091b63fd.pdf`).
- **BD-zvw**: belastingdienst.nl, "Percentages Zvw" (`…/prive/werk_en_inkomen/zorgverzekeringswet/veranderingen-bijdrage-zvw/percentages-zvw`).
- **BD-premies**: belastingdienst.nl, "Hoeveel moet u betalen" for the volksverzekeringen (`…/premies_volks_en_werknemersverzekeringen/volksverzekeringen/hoeveel_moet_u_betalen`).
- **BD-hk**: fisin 2026, "Heffingskortingen" (`https://www.belastingdienst.nl/wps/wcm/connect/fisin/fisin2026/heffingskortingen`).
- **BD-ahk**: belastingdienst.nl, "Tabel algemene heffingskorting 2026" (`…/heffingskortingen/algemene_heffingskorting/tabel-algemene-heffingskorting-2026`).

The full URLs are in `dmn/README.md` and in the model's `parameters_2026`.

| Parameter                                  | Value                  | Source              | Status          |
| ------------------------------------------ | ---------------------- | ------------------- | --------------- |
| First bracket limit, born on or after 1946 | 38.883                 | FO, BD-box1         | uit het ontwerp |
| First bracket limit, born before 1946      | 41.123                 | FO, BD-box1         | uit het ontwerp |
| Second bracket limit                       | 78.426                 | BD-box1             | te bevestigen   |
| Rate bracket 1, AOW age                    | 17,85 %                | FO, BD-box1         | uit het ontwerp |
| of which tax                               | 8,10 %                 | BD-cijfers, table 1 | te bevestigen   |
| of which Anw / Wlz / AOW premium           | 0,10 % / 9,65 % / none | BD-cijfers, table 1 | te bevestigen   |
| Rate bracket 2                             | 37,56 % (all tax)      | FO, BD-cijfers      | uit het ontwerp |
| Rate bracket 3                             | 49,50 % (all tax)      | FO, BD-cijfers      | uit het ontwerp |
| Maximum premium income volksverzekeringen  | 38.883                 | BD-premies          | te bevestigen   |
| AHK max, limit, phase-out                  | 1.556; 29.736; 3,195 % | FO, BD-ahk          | uit het ontwerp |
| OK max, limit, phase-out                   | 2.067; 46.002; 15 %    | FO, BD-cijfers      | uit het ontwerp |
| AOK                                        | 540                    | FO, BD-cijfers      | uit het ontwerp |
| Arbeidskorting, AOW age                    | four bands of FO §3.5  | FO, BD-cijfers      | uit het ontwerp |
| Credit split, AOW age: tax part            | 8,10 / 17,85           | derived, BD-hk      | te bevestigen   |
| Credit split, AOW age: premium part        | 9,75 / 17,85           | derived, BD-hk      | te bevestigen   |
| Zvw rate, withheld or on the assessment    | 4,85 %                 | BD-zvw              | te bevestigen   |
| Zvw maximum bijdrage-inkomen               | 79.409                 | BD-zvw              | te bevestigen   |

**The credit split is derived, not published.** BD-hk gives the split for people under the
AOW age (8,10/35,75 tax, 27,65/35,75 premium). It says that a scheme a person is not insured
for is left out of the calculation, and that a person who pays no premium gets only the tax
part. For the AOW age, without AOW premium, that rule gives 8,10/17,85 and 9,75/17,85. No
official 2026 table for the AOW age was found. Open question 8.

**One official page disagrees.** The fisin 2026 page "Belastingberekening" prints 35,75 % as
bracket 1 for people born in or after 1946 who have the AOW age. Three other official sources
(BD-box1, BD-cijfers and the design) give 17,85 %, which the model uses. Open question 9.

With Zvw at 4,85 % and every source withholding it, Bram's Zvw is € 2.667,50 due and
€ 2.667,50 withheld (55.000 × 4,85 %, below the maximum). His Zvw withheld to 31 August: SVB
€ 402,55, Metabo € 671,73, Recycle Steel € 606,25, lijfrente € 162,48 (entered by Bram).
Expected September to December: SVB € 179,45, Metabo € 298,27, Recycle Steel € 266,75 (so each
payer's year adds up to 4,85 % of its gross), lijfrente € 80,03 (estimated by F09, as Bram does
not enter it).

### Golden values (DMN-level tests)

Formula results (D7), whole-year AOW age, AOK only where a scenario says so:

| Verzamelinkomen | AHK      | OK       |
| --------------- | -------- | -------- |
| 29.000          | 1.556,00 | 2.067,00 |
| 50.000          | 908,57   | 1.467,30 |
| 55.000          | 748,82   | 717,30   |
| 60.000          | 589,07   | 0,00     |

Also tested at DMN level: Bram's scenario A, B and C figures (above); the four scenarios'
statuses; T09 (a double delivery is counted once and listed under `vervallen`); T10 (AOK 540
only with `aowNormAlleenstaande` true from SVB; null gives 0 and INDICATIEF); T12 (the model
answers only for `belastingjaar` 2026; another year gives out of scope with the reason); the
BEREKEND path (all sources from a source, parameters `bevestigd` in the test copy, list
confirmed); born before 1946 (first bracket limit 41.123).

Rounding: each reported component rounded to cents, half up, and totals summed from the
rounded components (see "Decisions"); the trace's `tussenresultaten` hold the rounded values
the screens show (open question 4).

### Validation before deployment

Owner, 10 December 2026: the PA DMN is validated with the Linked Data Explorer (LDE) before
every deployment, local or public.

- **The validator:** `POST /v1/dmns/validate` on the LDE backend, `http://localhost:3001` by
  default (`LDE_BASE_URL` overrides it). Body `{ "content": "<the DMN XML>" }`. It runs locally
  in the LDE, without Operaton, and checks five layers: `base`, `business`, `execution`,
  `interaction`, `content`. The answer is `200` with `data.valid`, `data.parseError`, the issues
  per layer (`severity` `error`, `warning` or `info`, a `code` such as `BIZ-006`, a `message`,
  and where known `location`, `line`, `column`) and `data.summary` (counts per severity). A
  `400`, `413` or `500` is a problem response, not a verdict.
- **`scripts/validate-dmn.sh`** sends every `.dmn` file in `dmn/` and prints the issues per
  layer with their codes and lines. It exits non-zero when `data.valid` is false (a parse error
  or any `error`), when the validator answers anything but `200`, or when the LDE cannot be
  reached; warnings and infos are printed and do not block. `npm run validate:dmn` runs it.
- **Both deploy scripts run it first** and deploy nothing when it fails:
  `scripts/deploy-dmn-local.sh` (the builder) and `scripts/deploy-dmn-public.sh` (the owner). An
  unreachable LDE stops the deployment with `Start de Linked Data Explorer op localhost:3001 en
probeer het opnieuw.`; there is no flag to skip the check. In CI the message names the
  job's service container `lde` and where its log is (19 December 2026).
- **The LDE is the owner's server.** The builder never starts or stops it; when it is not
  running, the builder asks the owner to start it.
- **Known warnings are recorded, not hidden.** A warning the PA model keeps on purpose (for
  example a rule the LDE catalogue flags but Operaton accepts) is listed with its code and reason
  in `dmn/README.md`; the script still prints it.
- **Evidence:** the builder shows the validator's summary when it reports a DMN task done, and
  `dmn/README.md` records, per deployed version, the validation result it was deployed with.
- **CI** runs the same validation against the LDE's published image, a service container of the
  deploy workflows, before the DMN-level tests against the Operaton container (since 18 December
  2026; `2026-12-18-engine-equivalence-design.md`).

### Deployment

Local Operaton: `scripts/deploy-dmn-local.sh` and `scripts/evaluate-dmn-local.sh`, adapted
from LVG (refuse any engine but `localhost:8081`), now preceded by `scripts/validate-dmn.sh`.
Public Operaton: the owner runs `scripts/deploy-dmn-public.sh` (O9), new work (LVG has no public
deploy script), which also validates first. `dmn/README.md` records each deployed version and
definition id. The API reads the deployed version from Operaton for every evaluation and puts it
in the trace, so a new deployment counts from the next forecast on (owner, 18 December 2026; until
then it was read once per instance and a new version waited for a restart).

## The trace

Every forecast response carries `spoor` (design §3.9, §9.2):

| Field              | Content                                                                                                                                                                                                                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `berekeningId`     | `pa-2026-` and the first 8 hex digits of a SHA-256 over the canonical inputs, the decision version and the parameter set id                                                                                                                                                        |
| `berekendOp`       | Time of the calculation (not part of the id)                                                                                                                                                                                                                                       |
| `belastingjaar`    | `2026`                                                                                                                                                                                                                                                                             |
| `regelversie`      | `beslissing` (`pa_prognose_2026`), `versie`, `definitieId`                                                                                                                                                                                                                         |
| `parameterset`     | `id` (`2026.1`), `bevestigd`, the values used, each with `bron` and `status`                                                                                                                                                                                                       |
| `invoer`           | The exact DMN inputs; per item `gegeven` (D-code), `waarde`, `bron`, `herkomst` (`BRON`/`BURGER`), `peildatum`; for 6b (contract 1.3.0) `eenheid` (`EURO`, `DATUM`, `JAAR`, `JA_NEE`, `CODE`, `TEKST`, `LAND`) and, for coded or empty values, `waardeTekst`; `waarde` stays exact |
| `tussenresultaten` | Per decision: `regel` (F-code), `beslissing`, `uitkomst` (exact values)                                                                                                                                                                                                            |
| `status`           | `code`, `redenen`, `ontbrekend`                                                                                                                                                                                                                                                    |

Replay: `api/test/replay.test.js` keeps stored traces for the four scenarios. It sends each
trace's `invoer` to the decision and asserts the same `tussenresultaten`, `status` and
`berekeningId`; against local Operaton and in CI against the container. A change to the DMN
or the parameters that changes a result fails it, and the stored trace is renewed in the same
commit, deliberately.

## Front end

As LVG's spec, "Front-end architecture": React 18, React Router 7 (data mode), strict
TypeScript, Vite 8, LUX components, tokens and font, SCSS modules, zod in `src/api/schemas.ts`,
Vitest with Testing Library, jsdom and axe; Playwright with `@axe-core/playwright` and a CSP
check. `src/shell/` replaces LVG's `src/frame/`. Copied from LVG and adapted: `vite/`
(`paApiPlugin.js`, `luxCssPlugin.js`, `swaHeadersPlugin.js`, `socialMetaPlugin.js`),
`scripts/`, `eslint.config.mjs`, `.npmrc`, `.husky/`, the workflows.

## Accessibility and language

WCAG 2.2 AA as LVG: one H1 per page, focus to the H1 after navigation, a skip link, visible
focus, no meaning in colour alone (each status has its text), tables with captions, form
errors linked to their fields and summarised, `<meter>` with the amount in text. Axe in every
component, page and walkthrough test. Interface copy in Dutch at B1; amounts with `Intl` in
`nl-NL` (`€ 12.994,16`; whole amounts without cents where the API sends whole euros).

## Privacy and security

- No BSN anywhere; opaque ids for the person and sources.
- No personal data in URLs, logs or browser storage. `sessionStorage` holds only the session
  UUID and the scenario name. The added lijfrente lives in the API's memory for the session.
- Strict CSP (`style-src 'self'`, no `unsafe-inline` or `unsafe-eval`) on both sites and in
  `vite preview`.
- Operaton only from `api/`; `check-bundle` forbids Operaton URLs, `localhost:8081` and
  `demo:demo` in `dist/`.
- Logs carry an error's name, never its message or request data.
- Supply chain as LVG's `SECURITY-PIPELINE.md`: pinned actions, the 14-day cooldown, the
  dependency register gate, audit, SBOM, Semgrep, zizmor.

## Testing and verification

| Area         | Evidence                                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract     | ADR linter passes; every handler response and every example validates against its schema                                                                                          |
| DMN validity | `npm run validate:dmn`: the LDE validator reports `valid: true` for every file in `dmn/`; run before every deployment and shown when a DMN task is reported done                  |
| DMN          | `npm run test:dmn`: golden values, the four scenarios, B and C, T09, T10, T12, the BEREKEND path, born before 1946; against real Operaton                                         |
| API          | Handlers per resource and scenario with a mocked Operaton; the sandbox; problem+json; replay of stored traces                                                                     |
| Client       | Each zod schema accepts the contract's examples and rejects a broken response                                                                                                     |
| Pages        | One test per page: filled state from a contract example, each status, the error state, axe                                                                                        |
| Walkthroughs | Playwright on the built site with the CSP: Bram from start to screen 8 with the lijfrente added; the three status scenarios; `Opnieuw beginnen`; keyboard only; axe on every page |
| Bundle       | `check-bundle` finds no Operaton URL or credential in `dist/`                                                                                                                     |
| By hand      | The owner's visual check of every screen on the preview, desktop and 375 px                                                                                                       |

## Errata in the functional design v0.2

Logged here and in `dmn/README.md`. The build follows the last column.

| #   | Where in v0.2          | What the design says                                                                                        | What the build does                                                         |
| --- | ---------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| E1  | §1.2, T01              | Bram born 1959, AOW in 2025 (inconsistent, flagged)                                                         | Born 12 May 1958, AOW since 12 May 2025 (D6)                                |
| E2  | F06, §3.2              | AHK nil at 78.423 / 78.426 / 78.427                                                                         | Formula; nil at about 78.437,09; mismatch logged (D7)                       |
| E3  | §3.7 table, correction | AHK at 60.000 is 588,06; total 1.128,06                                                                     | 589,07; total with AOK 1.129,07 (D7)                                        |
| E4  | §5.3                   | BEREKEND needs D01–D15 complete, incl. optional D08 and conditional D13                                     | Required items only (D8)                                                    |
| E5  | §4.3.2b vs §3.9        | Data destroyed after 15 min, yet calculations reproducible later                                            | Stateless, trace in the response, no TTL in the baseline (D9)               |
| E6  | §3.6, §10.1d           | Zvw parameters and tax/premium split not specified                                                          | Official 2026 values, flagged (D5)                                          |
| E7  | §1.2 vs wireframe 03   | Lijfrente LHK "Nee" in the text, "ONBEKEND" on the wireframe                                                | Not in the mock; the citizen's own answer; the walkthrough enters Nee (O4)  |
| E8  | §5.1 vs §6.2           | Step names and count differ between chapter 5 and wireframe 00                                              | Screens follow chapter 6; the step indicator counts the eight screens       |
| E9  | §6                     | Building blocks 1, 2 and 4; no block 3                                                                      | Noted only                                                                  |
| E10 | §4.2, D14/D15          | Withheld LH and Zvw only cumulative to the peildatum; no expected rest-of-year withholding, which F10 needs | The mock payers deliver expected withholdings for the rest of the year (O2) |

## Open questions

Answered on 9 December 2026: O1 to O9 (see "Decisions").

1. **Copy.** All interface copy is mock copy in B1. Who reviews it (the design team, the
   Belastingdienst), and when?
2. **Parameter set certification.** Who certifies set 2026.1 so results can be BEREKEND (design
   §8.2)? Until then every result is at most INDICATIEF (D5).
3. **Withholding model.** The mock payers' withholding (O2) and scenario B's simulation are a
   simplified model of the payroll tax tables: flat first-bracket rate, full credits, no
   table rounding. Should a later iteration use the official tables?
4. **Rounding.** Each component rounded half up to cents, totals summed from them. The
   Belastingdienst rounds credits and the assessment its own way (the AHK table says the
   assessment can differ by a euro); which rule applies to the forecast?
5. **Feedback button** (O7): which target, and when?
6. **Links.** The Belastingdienst links on screen 8 point to public information pages; is
   there a better target for requesting a provisional assessment (Mijn Belastingdienst)?
7. **The TTL** (D9) for when real sources are connected.
8. **Credit split at the AOW age.** No official 2026 table splits the heffingskortingen into
   tax and premium parts for the AOW age; 8,10/17,85 and 9,75/17,85 are derived from the
   Belastingdienst's rule (see "Parameter set 2026.1"). Which split does the fiscal team confirm?
9. **Conflicting official page.** The fisin 2026 page "Belastingberekening" shows 35,75 % for
   bracket 1 at the AOW age; three other official sources give 17,85 %. To report to the
   Belastingdienst, or to confirm with the fiscal team.
10. **DMN validation in CI.** _Answered on 18 December 2026: CI runs the LDE's published image
    (`2026-12-18-engine-equivalence-design.md`)._ The LDE validator runs on `localhost:3001`, so only the
    workstation validates. LDE also runs at `acc.backend.linkeddata.open-regels.nl` and
    `backend.linkeddata.open-regels.nl`; should CI validate against one of them, so a pull
    request that changes `dmn/` is checked too?
