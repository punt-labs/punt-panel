# Development workflow

This is punt-kit's
[workflow standard](https://github.com/punt-labs/punt-kit/blob/main/standards/workflow.md)
for this repository: a backlog, pull requests taken from it, and tasks handed to
workers inside a pull request. Only what is particular to punt-panel is here.

## Backlog

Work is tracked in Linear, on the Punt Labs team, under the label
`repo:punt-panel`. The standard's order means this here:

1. **Security.** A tool's text escaping its section, or a leaked key.
2. **Broken use.** The panel missing, stuck, or covering the conversation; a
   choice not kept; a press that does nothing.
3. **The epic in progress.**
4. **What slows work down.** A flaky live test, or a new Claude Code version the
   pinned one has fallen behind.
5. **Features.** A new section or control.

## Pull request

1. Branch from main. Nothing reaches main another way.
2. Start a fix with a test that fails without it.
3. Run `make check` before each commit.
4. Add a CHANGELOG entry when a person using the panel, or a tool's author,
   would notice the change.
5. Review the diff locally, with Qodo, `code-reviewer` and
   `silent-failure-hunter`, until nothing is left to fix. Then open the pull
   request.
6. Merge under the
   [review standard](https://github.com/punt-labs/punt-kit/blob/main/standards/pr-review.md):
   checks green, every finding answered, no open thread.

## Verification

`make test-live` installs the mods from the checkout and uses them in a real
session: bar, sidebar, clicks, resizing and restarts. It must pass on the pull
request, and runs again on main after the merge.

Pixels are judged by a person. For a change to the drawing, start a session with
`--plugin-dir`, compare it with OpenCode's sidebar, and put a screenshot in the
pull request. A change to documents or CI alone needs neither.

## Workers

| Task | Worker | Evaluator |
| --- | --- | --- |
| Drawing and wording (`theme.ts`, `*-view.tsx`, `row.ts`, `text.ts`) | `edt` | `dna` |
| Panel behavior and the tools' API (`plugin/`) | `mdm` | `rop` |
| A tool's section (`providers/`) | `mdm` | `rop` |
| CI, Nix, `tools/` and releases | `adb` | `djb` |
| Documents | `mdm` | `rop` |

Every contract for a worker carries this text:

> **Goal.** Good design, stated as responsibilities: which file owns what, and
> who depends on what. Coverage and size limits are signals of that, never
> targets. A change that moves a number without improving the design is rejected
> even when the check passes.
>
> **Forbidden.** Raising a number in `coverage.json`. Loosening a rule or limit
> in `eslint.config.mts`. Restoring files from Git (`git show REV:path > path`,
> `checkout --`, `restore`, `reset`, `stash`), `rm`, `clean`, or switching
> branches. Pushing, or touching a pull request. Piping a check through `head`,
> `tail` or `grep`.
>
> **When coverage falls: stop.** Report the design and the numbers.
>
> **Evidence, not claims.** Save the full output of `make check` under `.tmp/`
> and cite it. Commit one logical step at a time, each passing `make check`, with
> no more than 30 minutes uncommitted.

## Formal classes

One: saving and restoring a person's choices (`choices.ts`, `single-flight.ts`).
It has to survive reloads, failed saves and two sessions at once. There is no
formal model yet. Until there is, a change there needs a test for each ordering
it affects, in `saving.test.ts` or `recovery.test.ts`.

## Release

1. In a pull request, run `npm version X.Y.Z --no-git-tag-version`, set the same
   version in each `plugin.json`, and move the CHANGELOG's `Unreleased` entries
   under `## [X.Y.Z] - YYYY-MM-DD`. `make inventory` fails if the versions differ.
2. Run `make release-notes TAG=vX.Y.Z`. It refuses a wrong version, missing
   notes, and anything but an empty `[Unreleased]` section.
3. After the merge, tag that commit on main `vX.Y.Z` and push the tag. GitHub
   refuses to move or delete a version tag, so a mistake takes a new version.

The Release workflow checks the tag, runs every check on Linux and macOS for that
commit, then publishes the GitHub release. If a check fails, nothing is published.
