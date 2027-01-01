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

## Quality Gates

Work in the Nix shell and run before every commit:

    make check

[CONTRIBUTING.md](CONTRIBUTING.md) has the setup. [TESTING.md](TESTING.md) says
what each part proves and which limits apply. Look at drawing changes in a
session with `--plugin-dir` too. Every change goes through a pull request.
[docs/WORKFLOW.md](docs/WORKFLOW.md) has the steps, releases included.

`.claude/rules/` holds copies of punt-kit's `lang-rules/`. Change them there and
copy them again, never here. Their relative links are to files in
[punt-kit](https://github.com/punt-labs/punt-kit). `host-plugins.md` loads by itself
only for `TESTING.md` and some pages in `docs/`, so read it before you change a
README in `plugin/` or `providers/`.

## Documents

A change updates the documents it makes wrong, in the same pull request.

| Document | For |
| --- | --- |
| `README.md`, `plugin/README.md`, `providers/*/README.md` | People using the panel |
| `docs/ADDING-A-TOOL.md` | Authors of tools that show a section |
| `CONTRIBUTING.md`, `TESTING.md`, `docs/WORKFLOW.md` | People changing this repository |
| `DESIGN.md` | Why it is the way it is |

@.punt-labs/biff/CLAUDE.md
@.punt-labs/punt/CLAUDE.md
@.punt-labs/z-spec/CLAUDE.md
@.punt-labs/beadle/CLAUDE.md
