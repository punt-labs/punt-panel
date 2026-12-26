# punt-panel

A Claude Code mod that draws one sidebar for all Punt Labs tools. OpenCode's
sidebar is the reference for look and behavior.

- `plugin/` draws everything. `hooks/layout.ts` holds sizes, colors and limits.
- `providers/<tool>/` are separate mods that only send data and answer presses.
  They never draw and never learn which form is on screen.
- `$.panel.put` and `remove` do their work inside the added noun, not in hooks.
  A tool calls them while answering a press, and Claude Code skips a mod's hooks
  on a call that mod itself set off.
- Pass `$` only to top-level functions; the validator refuses closures.

Run `make check` before a commit and `make types` after changing types. Tests
prove logic only: also start a session with `--plugin-dir` and look at it.
Every change goes through a pull request with a CHANGELOG entry.
