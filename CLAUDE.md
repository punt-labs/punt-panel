# punt-panel

One panel for Punt Labs tools in Claude Code and Pi. OpenCode's sidebar is the
reference for look and behavior.

- `plugin/` draws the panel in Claude Code. Its `hooks/register.ts` connects
  events and stores sections, which the Claude Code engine allows nowhere else.
- `providers/<tool>/` are separate mods that only send data and answer presses.
  They never draw and never learn which form is on screen. Each is installed
  alone, so shared code is copied; `make inventory` checks that the copies match.
- `pi/` draws the panel and stores sections in Pi. Both hosts use the modules
  listed in `pi/shared.mts` for order, limits, colors and widths. Those modules
  never import Claude Code. For both hosts, sizes and colors belong in
  `plugin/hooks/theme.ts` and section limits in `plugin/hooks/section.ts`.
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
