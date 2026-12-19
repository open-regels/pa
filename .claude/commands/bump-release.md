# bump-release

Cut a PA release: give it a release number, write that number to `package.json`, generate the
release SBOMs, and take it through `acc` to `main`, the stable site. Usage: `/bump-release`
(computes the next number) or `/bump-release YYYY.MM.N` (an explicit number).

The command of `cprmv`, `ttl-editor`, `linked-data-explorer` and `ronl-business-api`, adapted to
PA. PA has no changelog screen: a release is recorded in the iteration log of `docs/runbook.md`,
and its pull requests hold the detail.

> **Two numbers.** The **release number** (CalVer, root `package.json`) says which release a site
> runs; the test band shows it. The **contract version** (`api/package.json` and
> `api/openapi.yaml`) moves only with the API contract, in the pull request that changes it. This
> command never changes the contract version.

## What this command never does

- **Never pushes to `acc` or `main`, and never merges a pull request.** It opens the pull
  requests, watches their checks and reports; the owner merges.
- **Never commits without asking**, every time: stage, report, stop and ask.
- **Never adds attribution lines**, anywhere.
- **Never bypasses a gate**: no `--no-verify`, no skipped hook. A failing check is read and fixed,
  or reported.
- **Never starts or stops a server, never runs `npm ci`, never writes an Azure setting.** It hands
  the owner the command.

## Steps

### 0. Open pull requests and what stable needs

Do this before computing anything.

```bash
git fetch --prune origin
gh pr list --state open --json number,title,author,baseRefName
gh run list --branch acc --limit 4          # the last deploy of acc must be green
```

1. Present the open pull requests and ask which belong in this release: all, some or none. The
   owner merges those first, into `acc`; each merge deploys the acceptance site. Dependency pull
   requests rewrite the lockfile that step 2 edits, so they go before it. Read each one's checks:
   `gh pr checks <n>`. A pull request without checks has not passed them.
2. **What stable needs.** The promotion brings code to the stable site that has run on `acc` with
   the settings of `acc`. Look for settings and manual steps that came in since the last release:

   ```bash
   git log --no-merges --format='%h %s%n%b' origin/main..origin/acc
   git diff --stat origin/main origin/acc -- scripts .github api/src/operaton api/src/regels
   az staticwebapp appsettings list -n pa-stable -g RONL-Preproduction \
     --subscription "PDR - C1380" --query "keys(properties)" -o tsv    # names only, never values
   ```

   A missing setting is the owner's to add, with the script in `scripts/`, **before** the promotion
   is merged. `PA_SCENARIOS` and the `GITLAB_` settings belong to `acc` only.

3. **The rules.** Stable follows the publication in TriplyDB, not this release. Check that a
   version that is not fictional is the current one:

   ```bash
   curl -fsS https://acc.pa.open-regels.nl/api/v1/regelversies
   ```

### 1. Compute the release number

CalVer `YYYY.MM.N`: `2026.12.0` is the first release in December 2026, `2026.12.1` the next in
that month, `2027.01.0` the first of the next month. No git tags and no GitHub Releases.

`acc` can be ahead of `main`: a release that was merged into `acc` and never promoted. Then ask:
finish that one (step 4), or fold it into a new, later number.

```bash
EXPLICIT=""        # or the number passed to /bump-release
MONTH=${MONTH:-$(date +%Y.%m)}
release_on() { git show "origin/$1:package.json" | sed -n 's/^  "version": "\([^"]*\)".*/\1/p' | tr -d '\r'; }
LAST_MAIN=$(release_on main); LAST_ACC=$(release_on acc)
# sort -V, never a lexical sort: 2026.12.10 is later than 2026.12.9.
LAST=$(printf '%s\n' "$LAST_MAIN" "$LAST_ACC" | sort -V | tail -n 1)
if [ -n "$EXPLICIT" ]; then NEXT=$EXPLICIT
elif [ "${LAST%.*}" = "$MONTH" ]; then NEXT="$MONTH.$((10#${LAST##*.} + 1))"
else NEXT="$MONTH.0"; fi
if ! [[ "$NEXT" =~ ^[0-9]{4}\.(0[1-9]|1[0-2])\.(0|[1-9][0-9]*)$ ]]; then
  echo "REFUSED: $NEXT is not YYYY.MM.N"; NEXT=""
elif [ "$(printf '%s\n' "$LAST" "$NEXT" | sort -V | tail -n 1)" = "$LAST" ]; then
  echo "REFUSED: $NEXT is not later than $LAST"; NEXT=""
fi
echo "main: $LAST_MAIN  acc: $LAST_ACC  next: ${NEXT:-none}"
```

When it says REFUSED, stop and ask.

### 2. Prepare the release

Branch from `origin/acc`: `git switch -c "chore/release-$NEXT" origin/acc`. Something that has to be
fixed for the release gets its own commit on this branch, before the release commit.

1. **The number**, by hand, in `package.json` and twice in `package-lock.json` (the top-level
   `version` and that of `packages[""]`). **Never `npm version`**: it rewrites `2027.01.0` to
   `2027.1.0`. Leave `api/` alone.
2. **The SBOMs**, after the number, because the file names carry the versions:

   ```bash
   npm run sbom && npm run sbom:check
   ```

   They are `docs/sbom/pa-<release>.cdx.json` and `api/docs/sbom/pa-api-<contract>.cdx.json`, of
   production dependencies only. The first is always new. The second is new when the contract
   version moved since the last release, and rewritten when only its dependencies did. Files of
   earlier releases stay. Run `sbom:check` again after anything that moves a lockfile.

3. **The log**: an entry at the top of the iteration log in `docs/runbook.md`, or lines in the
   newest one, with the release number, the pull requests since the last release, what a user or an
   operator notices, and manual steps. Take it from the commit bodies (`git log` in step 0). Name
   nothing as released that is still behind a pull request. Move the state in `docs/roadmap.md` and
   correct sentences that say "after the next release" (`grep -rn "next release" --include=*.md .`).
4. **Check**, then stage:

   ```bash
   npm run deps:check && npm run lint && npm run typecheck && npm run check-format
   npm run lint:contract && npm run check-supply-chain && npm run build && npm run check-bundle
   npm test            # then, not at the same time:
   npm run test:api
   ```

   The DMN tests and the walkthroughs run in CI on the pull request, against its own Operaton. Run
   them here only when the branch changes more than the release files.

Report the number, the contract version, what the release holds and the results, with the draft of
the log entry. **Ask whether to commit.** The message is `chore: release YYYY.MM.N`, with a body
that says what the release brings.

### 3. Into `acc`

After the owner's yes: push, and open the pull request with its body from a file.

```bash
git push -u origin "chore/release-$NEXT"
gh pr create --base acc --title "Release $NEXT" --body-file <file>
gh pr checks <n> --watch
```

`release-sbom` runs the strict SBOM check on this pull request. Report the address; the owner
merges. Merging deploys `acc`. Then check that the site runs it:

```bash
check_site() {   # <site> <release> <merge commit> <contract version>
  local js; js=$(curl -fsS "$1/" | grep -oE '/assets/[^"]+\.js' | sort -u | while read -r f; do curl -fsS "$1$f"; done)
  grep -qF "$2" <<<"$js" && echo "release $2 ok" || echo "release NOT $2"
  grep -qF "${3:0:7}" <<<"$js" && echo "build ${3:0:7} ok" || echo "build NOT ${3:0:7}"
  curl -fsS -D - -o /dev/null "$1/api/v1/openapi.json" | tr -d '\r' | grep -ix "api-version: $4" || echo "contract NOT $4"
  curl -fsS "$1/api/v1/prognoses/2026" | grep -oE '"nummer": ?"[0-9.]+"' | head -n 1
}
check_site https://acc.pa.open-regels.nl "$NEXT" "$(git rev-parse origin/acc)" <contract version>
```

### 4. Promote `acc` to `main`

```bash
git fetch --prune origin
git log --oneline --no-merges origin/main..origin/acc
gh pr create --base main --head acc --title "feat: promote release $NEXT to main" --body-file <file>
gh pr checks <n> --watch
```

The body says what the stable site gets, what stays off there (the scenario switch and the feedback
form), and any step before the merge, at the top. Everything on `acc` goes along, also what was
merged after step 3: look at the log above, and ask when it holds something the release does not
name.

The owner merges, with a merge commit. Merging deploys the stable site.

### 5. Confirm stable

Wait for `Deploy PA stable release` and `Release SBOM` on the merge commit
(`gh run list --branch main`), then:

```bash
check_site https://pa.open-regels.nl "$NEXT" "$(git rev-parse origin/main)" <contract version>
curl -fsS https://pa.open-regels.nl/api/v1/regelversies
curl -s -o /dev/null -w '%{http_code}\n' https://pa.open-regels.nl/uitleg/regelversies
```

The forecast must be there, the bundle must hold no scenario switch, and a scenario asked for with
`X-PA-Scenario` must be ignored. If something fails, stop and report.

### 6. Housekeeping

1. Fast-forward local `acc` and `main` to `origin`, and check out `acc`.
2. Delete the release branch, locally (`git branch -d`) and on `origin`, once its head is in
   `origin/acc`. GitHub does not delete it: `delete_branch_on_merge` is off.
3. Report worktrees and stashes.
4. The GitLab mirror, pushed by hand and only at a release:

   ```bash
   npm run check-mirror
   ```

   It compares `acc` and `main` and prints the push for a branch that is behind. Push only a
   fast-forward, with the printed command, after the owner's yes; when it says DIVERGED, stop. Run
   it again afterwards.

5. `npm run check-previews`: previews left behind by closed pull requests.
6. `npm run deps:check`. A stale install is the owner's `npm ci`.

## Report

The release number, the contract version, both pull requests with their merge commits, what each site
answers, the `Release SBOM` run, the mirror, and what is left to do.
