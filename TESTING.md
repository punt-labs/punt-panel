# Testing

`make check` runs everything below, on your machine and in CI. The tools and the
Claude Code version come from the Nix shell, so both get the same results.

| Command | What it proves | Where |
| --- | --- | --- |
| `make test` | Each mod works in the real engine, with a fake terminal, store and tools | `plugin/tests`, `providers/*/tests` |
| `make coverage` | Tests still run all the code they ran before | `coverage.json` counts the known gaps |
| `make test-live` | The mods install and work in a real session: bar, sidebar, clicks, resizing, restarts | `tools/installed.mts` |
| `make lint` | Type-aware rules, import order, comments on what is exported, size limits | `eslint.config.mts` |
| `make inventory` | No source file is left out of these checks or switches one off, and every package is pinned | `tools/inventory.mts` |
| `make unused` | No file, export or package is left over | `knip.json` |
| `make spelling` | Code and docs are spelled correctly | `cspell.json` holds our own words |
| `make typecheck` | Mods, tests and tools, against the engine's own types; Pi's code against a stand-in for them | `tsconfig.json`, `tools/tsconfig.json`, `pi/tsconfig.json` |
| `make validate` | Claude Code accepts each mod | |
| `make test-pi` | Shared modules, Pi layout, session isolation and fallback under the loader Pi uses | `pi/tests` |
| `make test-pi-live` | A pinned Pi keeps the draft and switches between sidebar and bar; a failing layout reader gives one warning | `tools/pi-installed.mts` |
| `make test-tools` | The coverage and release tools themselves | `tools/tests` |
| `make workflows` | The GitHub workflows are valid, and not written in a way known to be unsafe | `.github/workflows`, `.github/zizmor.yml` |
| `make secrets` | No commit, merges included, holds a key or password that Gitleaks recognizes | `.gitleaks.toml` |
| `make docs` | The Markdown is well formed, and links between files work | `.markdownlint.jsonc` |

`make audit` is not part of `make check`, because its answer can change on a day
when the code does not. It looks for vulnerable, tampered or needlessly duplicated
packages, and for GitHub actions with a known vulnerability, every night.

## When it runs

| Workflow | When | What |
| --- | --- | --- |
| Lint, Tests, Docs | Every pull request and push to main | `make check` in parts, on Linux |
| Nightly | Each night main has changed, or by hand | `make check` on Linux and macOS |
| Packages | Every night, or by hand | `make audit` |
| Release | A version tag | `make check` on Linux and macOS, then the GitHub release |

A failure on main, in Release or in a nightly run on main is announced to the team
through Biff, and the person who merged last fixes it. A run that is cancelled or
runs out of time is announced only for the nightly ones.

The slowest check on a pull request is Lint, at about a minute and a half. The
limit is ten.

A secret found by mistake goes in `.gitleaksignore` as `path:rule:line`, with a
comment saying why it is not one. A `gitleaks:allow` comment has no effect. A real one is revoked first: it stays in the
history.

## Writing tests

- Name a test for what a person would notice.
- Start a bug fix with a test that fails without it.
- Put fakes in `tests/`, not in a test: `Host` is Claude Code, `Store` the saved
  choices, `FakePanel` the panel as a tool sees it.
- Test recovery past the longest wait, 30 seconds, and both directions of every
  choice.

## Limits

They match Punt Labs' Python standard: 300 lines a file, 50 a function, 4
parameters, 3 classes a file, complexity 10. No file can switch a rule off for
itself. Panel modules import inward only; `LAYERS` in `eslint.config.mts` has
the order. The modules in `pi/shared.mts` may not import Claude Code at all, types
included.

## Where the rules come from

They are Punt Labs' TypeScript host rules, plus what Pi, typescript-eslint and
TanStack Query check in their own code. A rule that is off has its reason beside
it in `eslint.config.mts`. Theirs that do not apply here: package size and
publishing checks, since the mods are not npm packages, and their test-runner
rules, since Claude Code's test kit is not one they know.

When a package is added or updated, `.npmrc` has npm pick an exact version at
least a week old. The only packages that may be named without a version are the
ones Pi supplies, as peers, each pinned in `devDependencies` too. npm never runs a package's own install scripts.

## Coverage

The test kit cannot measure coverage, so `make coverage` copies each mod, adds
counters and runs its tests on the copy. It does the same for `pi/`. A new gap fails the check. So does a
closed one, until `coverage.json` records it. Raising a number there is a choice
for the reviewer. Code that runs is not proof that a test would notice it break,
so break it once and see. A page per file is written to
`.tmp/quality/report/index.html`.

One path is not counted: a person clicking `✕`. The kit cannot act it out, so
`make test-live` clicks it in a real session.

## Live sessions

`make types` and `make test-live` start real sessions on a terminal of their
own, in an empty home folder with a made-up API key. They never send a prompt or
touch your settings.
