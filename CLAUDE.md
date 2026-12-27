# punt-panel

A Claude Code mod that draws one sidebar for all Punt Labs tools. OpenCode's
sidebar is the reference for look and behavior.

- `plugin/` draws everything. Sizes and colors are in `hooks/theme.ts`, limits in
  `hooks/section.ts`. `hooks/register.ts` connects events to the rest, and
  stores sections, which the engine allows nowhere else.
- `providers/<tool>/` are separate mods that only send data and answer presses.
  They never draw and never learn which form is on screen. Each is installed
  alone, so shared code is copied; `make inventory` checks that the copies match.
- `pi/` holds what only Pi needs. The modules in `pi/shared.mts` run in both, so
  they never import Claude Code.
- `$.panel.put` and `remove` do their work inside the added noun, not in hooks.
  A tool calls them while answering a press, and Claude Code skips a mod's hooks
  on a call that mod itself set off.
- Pass `$` only to top-level functions, and read a state atom only in the file
  that defines it. The engine refuses anything else.

Work in the Nix shell (`direnv allow` once, or `nix develop`) and run
`make check` before a commit. [TESTING.md](TESTING.md) says what each part
proves and which limits apply. Look at drawing changes in a session with
`--plugin-dir` too. Every change goes through a pull request.
[docs/WORKFLOW.md](docs/WORKFLOW.md) has the steps, releases included.

@.punt-labs/biff/CLAUDE.md
@.punt-labs/punt/CLAUDE.md
