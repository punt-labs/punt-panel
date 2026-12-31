# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.2.0] - 2026-12-30

### Added

- A Quarry section, `punt-panel-quarry`. It has a switch that turns Quarry on or
  off for the checkout, how many memories the agent has, how many of the
  repository's documents are indexed, and how long ago the newest one was.

### Changed

- The README installs the panel and its sections from the Punt Labs
  marketplace, `punt-labs/claude-plugins`.

### Fixed

- The Vox section keeps its voice, Notify and Voice rows when only the music
  cannot be read. It said that all of Vox was unavailable.

## [0.1.0] - 2026-12-29

### Added

- A design system for tool sections: layout, toggles and the commands beside
  them, Wake, tones, wording and states. It has pictures of real sections.
- Pi can show tool sections beside the conversation in wide fullscreen terminals
  or in one line above the input. If docking is unavailable it explains why
  once and keeps the bar. This preview does not install any providers.
- Pi shows Biff unread counts and Lux scene and wake status from compatible
  extensions in the same session. The sidebar also shows the conversation name,
  context usage, registered MCP tool counts and working directory with branch.
- The Pi sidebar and bar follow theme changes. A space separates the sidebar
  from the model name in the footer. Biff's online count updates without a
  clock in Pi. Claude Code still shows the time. Pi shows the native wake
  commands `/biff:wake` and `/lux:wake` only when available.
- Pi remembers `/punt-panel show` or `/punt-panel hide` and which headings you
  folded. `/punt-panel` alone reports the choice without changing it.
- A sidebar, and a one-line bar for narrow or non-fullscreen terminals, shared
  by all Punt Labs tools.
- `/punt-panel show` and `/punt-panel hide` for the sidebar. Visibility and folded sections are saved.
- `$.panel.put`, `$.panel.remove` and `panel.press` for tools.
- Sections for MCP servers, Biff, Lux and Vox.
- Vox's section has switches for notifications, speech and music. It follows the
  session's folder, and shows what Claude changes in Vox at once.
- `$.panel.unavailable` for a tool that cannot reach its own service.
- A Nix and direnv development shell with a pinned Claude Code.
- Type-aware linting, strict type checks, measured coverage and a check of the
  installed mods in a real session, all in `make check` and CI.
- Checks for unused code, spelling, broken links and unsafe workflows, and a
  nightly check for vulnerable, tampered or duplicate packages.
- A scan for keys and passwords, before each commit and over the whole history.
- Nightly checks on Linux and macOS, and GitHub releases made from version tags.

### Fixed

- Names and switches stay easy to read when the terminal is light and Claude
  Code's theme is dark, colorblind and ANSI themes included.
- On a light theme the panel was white text on black. It now uses Claude Code's
  own colors there, and on the colorblind and ANSI dark themes.
- The sidebar had a gray frame around it.
- A row under the pointer was a patchwork of bright colors. It now has one quiet
  gray background.
- The bar touched the text above it. A blank line now separates them.
- The heading showed the folder's name even when the session had a title.
- Biff's row says `Wake on` or `Wake off`, as in OpenCode, not `mesg on`.
- The count of Biff sessions changed when the session's shell moved to another
  folder. It now stays with the folder Claude Code started in.
- A long folder path is cut at a folder name, not inside one.
- The Lux section counted every window on the display. It now shows this
  session's own, by name.
- Names of Lux scenes are indented, and long ones wrap, as in OpenCode.
- Narrowing a wide terminal left the sidebar across the conversation instead of
  showing the bar.
- Two quick presses on a heading count as two, and a choice made while the saved
  one loads is kept.
- An untitled session on a branch such as `feat/sidebar` is headed by its
  folder's name.
- A failed save is reported once, and a failure to add `/punt-panel` no longer keeps
  the saved choices from loading.
