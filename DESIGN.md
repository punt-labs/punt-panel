# Design decisions

OpenCode's sidebar is the reference. Where Claude Code allows it, punt-panel
matches its wording, spacing and colors.

## Who does what

1. **punt-panel draws everything.** It owns order, layout, colors, limits and
   the choice between sidebar and bar. Tools send data and answer presses.
2. **Tools are never told which form is on screen.** Every section carries both
   `rows` for the sidebar and a `summary` for the bar and folded heading.
3. **The API is four calls:** `$.panel.put`, `$.panel.unavailable`,
   `$.panel.remove` and `panel.press`. The panel words "unavailable" itself, so
   every tool says it alike.
4. **Each tool's section is a separate mod.** The Biff, Lux, Vox and Quarry ones live in this
   repo until their own plugins take them over.
5. **Claude Code and Pi share modules, not copies.** The shared ones, listed in
   `pi/shared.mts`, stay in `plugin/hooks/`, because Claude Code installs
   `plugin/` alone. Pi installs the whole repository, so `pi/` imports them from
   there. They know nothing of Claude Code, and a check keeps it so.
6. **The rules for saved choices are shared; where they are kept is not.**
   `saved-choices.ts` decides what wins, what is saved and when to retry. Each
   program gives it a `ChoiceHost`: its own session, store, clock and message.

## Look

1. **Text colors are sampled from OpenCode's screen:** text `#ffffff`, muted
   `#808080`, warning `#f5a742`, good `#9ee77a`. Error, `#e06c75`, comes from its
   theme source. Claude Code's dark theme gets these. Any other theme gets Claude
   Code's own colors: people pick the colorblind and ANSI themes for their
   colors, and `auto` and custom themes do not say whether they are light or dark.
   On every theme main text is left to the terminal's own text color, because the
   terminal can be light while Claude Code's theme is dark.
   In Claude Code the sidebar has no background, because Claude Code paints a gray
   frame around one that has. In Pi it is OpenCode's `#141414`.
   Under the pointer a pressable row gets the gray of a person's message.
2. **Text is 37 columns wide,** as in OpenCode, with one blank row between
   sections and the folder and branch pinned at the bottom. The bar has a blank
   row above it too, unless it gets only one row.
3. **Section order is fixed:** Context, MCP, Biff, Lux, Vox, Quarry, then others.
   Context shows only in the sidebar.
4. **MCP servers with trouble come first,** under short names that stay distinct.
5. **Limits:** 8 rows per section and then `N more`, 12 sections, 16-column
   titles. Control characters are removed from everything a tool sends.

## Behavior

1. **The sidebar needs the fullscreen layout and more than 120 columns,**
   OpenCode's rule. Otherwise the bar shows. A bar too narrow for every tool
   drops the least urgent first.
2. **Choices are durable.** Folding and show/hide apply at once and are saved. A
   failed save is reported and retried, even across a reload. The sidebar waits
   for the saved choice before it opens, so "off" is never briefly undone. Each
   fold is saved on its own, so two sessions keep each other's.
3. **Closing with `✕` means off.** `/punt-panel show` turns it back on. The
   command says which way, so repeating it is safe, and it saves the choice even
   where there is no room for the sidebar.
4. **Retries never stop.** They start at half a second and slow to 30 seconds.
5. **Controls change the tool's own setting.** `Wake on/off` has OpenCode's
   wording. In Claude Code it is the setting that `/biff:wake` and `/biff:mesg`
   change: while it is off, Biff sends no events that start a turn, and mail
   waits in the inbox.
6. **Biff's wake state is read from its session list.** The status file keeps
   the old value after a change.
7. **Lux shows only this session's scenes.** Its list has everyone's, so each is
   looked up over this session's connection, which finds only its own.
8. **Vox is read with its own command, every 30 seconds.** Its server cannot be
   used: Vox's hook runs on a mod's calls too, and swaps the answer for the line
   people see in the conversation. A press is shown at once, because Vox takes
   two seconds or more to report its settings. After Claude uses Vox it is asked
   again without waiting, and the music, which it reports sooner, is shown first.
   Vox cannot announce a change, so one made elsewhere waits for the next read.
9. **Vox's settings are those of the session's current folder,** as for Vox's own
   hooks. In a folder where Vox is off, they are those of the folder where the
   session started, so a visit elsewhere does not blank the section. The Music row
   always shows, because music belongs to the whole computer.
10. **The heading is read from the transcript.** Claude Code does not give a mod
    the session's title. A name set with `/rename` wins over the one Claude gives.
11. **Quarry is read with its own command, once a minute.** One read is up to
    six commands, and what Quarry holds changes slowly. A press, and Claude's own use of
    Quarry, are followed at once. After a refusal
    Quarry's own answer decides what is shown, because it can turn off and still end
    with an error. It is asked about the folder
    where the session started, and the collection is that of the nearest
    registered folder at or above it, as in Quarry. Ethos names the agent and the
    collection of its memories, by the session's id: what a mod runs does not get the
    environment that `ethos whoami` needs.

## Development

1. **The Nix shell pins everything,** Claude Code included. It is offered as
   `PUNT_PANEL_CLAUDE`, not on `PATH`, so your own `claude` is untouched. To
   move to a new version, change `nix/claude-code.json`.
2. **The engine's type files are not committed.** They are 1.3 MB and belong to
   one version. `make types` has the pinned Claude Code write them.
3. **Coverage gaps are counted in `coverage.json`.** The check fails when the
   count changes either way, so a loss is seen and a gain is kept. See [TESTING.md](TESTING.md).
4. **macOS is checked nightly and before a release,** not on pull requests: its
   runners cost ten times as much.
5. **The mods keep one name everywhere,** without the `-dev` ending other Punt
   Labs plugins use between releases. The Biff, Lux, Vox and Quarry mods depend on
   `punt-panel` by name, and people install from main, so a renamed one would
   not be found. `punt repo audit` reports this.
6. **There is no provenance level.** The mods are installed as source from Git;
   no binary or installer is built. One that is added needs SLSA Build L1 or
   higher.
7. **Pi's code is in `pi/`, not `plugins/pi/`,** and there is no
   `plugins/catalog.json`. Punt-kit's host standard asks for both. Pi installs the
   whole repository, and Claude Code needs `plugin/` where it is.

## Differences from OpenCode

- Claude Code draws a dividing line and a `✕` beside the sidebar. A mod cannot
  remove them.
- Only Pi has a `% cached` line, because Claude Code does not report it.
- Cost is Claude Code's own estimate.
- Claude Code places a sidebar nobody asked for only from 144 columns, or 110
  once a person has opened it.

## Claude Code behavior the code works around

- **Skipped hooks.** A mod's hooks do not run on a call that mod set off itself.
  Sections are therefore stored by the added call, not by a hook.
- **Reported width.** A docked sidebar takes 42 columns from the width a band is
  told. They are added back, or the sidebar would open and close for ever.
- **Moved sidebar.** When the terminal gets narrow, Claude Code moves a docked
  sidebar into the conversation and still calls it placed. Only the drawing is
  told, so the drawing reports it and the bar takes over.
