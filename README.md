# punt-panel

One sidebar for Punt Labs tools in Claude Code and Pi, modeled on OpenCode's.

In a fullscreen terminal wider than 120 columns, tools show in a sidebar on the
right. Anywhere else they share one line above the prompt:

```text
MCP 21 active · Biff 2 unread · Lux 2 scenes
```

The panel owns the layout. Tools send it data. In Claude Code they also
answer presses, with the same action in both forms.

## Pi preview

From the repository root, start `pi -e .` to load the local extension. It
shows the current conversation’s Biff mailbox and Lux connection when their
Pi extensions are installed. Older extensions that do not report status show
as unavailable, not as an empty mailbox or an empty display. The panel does
not connect either service or change wake.

Use `/punt-panel show` for the sidebar and `/punt-panel hide` for the one-line
bar. Run `/punt-panel` to check the saved choice without changing it. Click a
heading marked `▼` or `▶` to fold or expand it. The panel remembers both
choices across reloads and restarts. Resizing never changes the saved choice.

The panel asks a connected Biff session for status every 15 seconds. It never
reads mail. The Pi Tools bridge also reports the last successful online count
and its local time. `/biff wake` controls automatic turns independently of
message notifications. Lux sends the wake setting and titles of scenes owned by this
conversation, not their contents. Both use Pi’s local event bus.

In fullscreen, the sidebar reserves 42 columns without covering the editor.
It shows the conversation name (or folder), context usage when known, and the
working directory. The cache percentage describes the latest assistant prompt.
MCP counts are registered tools, not a connection check. Use `/mcp` for live
server status. These details never add a second line above the editor.
A terminal too short for all sections gets the one-line bar instead. If Pi
cannot supply its current layout, the panel explains once and uses the bar.
Regular mode always uses the bar. `make test-pi-live` checks
both layouts and the fallback in a private Pi terminal.

Listen for `punt-panel:ready` and publish the current section both on startup
and when the panel asks. Send `punt-panel:section` with `{ session, section }`
to add or replace a section, or `{ session, id }` to remove it. `session` is
`ctx.sessionManager.getSessionId()`. Use the same `PanelSection` data as
Claude Code; the panel chooses between the summary and rows.

## Claude Code use

- `/punt-panel show` shows the sidebar and `/punt-panel hide` hides it. Closing
  it with `✕` counts as hiding.
- Press a heading to fold its section.
- Both choices are saved and survive restarts.
- On a dark theme the text has OpenCode's colors. On a light, `auto` or custom
  theme it uses Claude Code's own.

Claude Code places a sidebar nobody asked for only from 144 columns. Between
121 and 143, run `/punt-panel show` once; after that it appears from 121 by itself.

## What each tool shows in Claude Code

- **Biff:** unread mail, whether messages wake the session, and who is online.
  Press to open the mail or change the setting.
- **Lux:** whether the display answers, and this session's scenes.
- **Vox:** the voice, speech or chimes, and the music that is playing. Press to
  switch to chimes and back, or to pause and resume the music.

## Install in Claude Code

Needs Claude Code 2.1.358 or later.

```text
/plugin marketplace add punt-labs/punt-panel
/plugin install punt-panel@punt-panel
/plugin install punt-panel-biff@punt-panel
/plugin install punt-panel-lux@punt-panel
/plugin install punt-panel-vox@punt-panel
```

## Add a Claude Code tool

List `punt-panel` under `dependencies` in the tool's `plugin.json`. Then send a
section whenever something changes, and answer its presses:

```ts
await $.panel.put({
  id: 'biff',
  title: 'Biff',
  summary: { text: '2 unread', tone: 'warning' },
  action: 'read',
  rows: [
    { dot: 'success', left: { text: 'claude:tty3' }, right: { text: '2 unread' }, action: 'read' },
  ],
})

on('panel.press', { section: 'biff' }, async ($, e) => {
  await openInbox($)
  return { value: { isHandled: true } }
})
```

`rows` fill the sidebar; one with `isNested` is a name in a list under the row above. `summary` fills the bar and a folded heading. Always
send both: a tool is never told which form is on screen. When the tool cannot
reach its own service, call `$.panel.unavailable({ id, title })`; the next `put`
ends it. The full contract is
[`plugin/types/index.d.ts`](plugin/types/index.d.ts).

## Develop

With [Nix](https://nixos.org) and [direnv](https://direnv.net), run
`direnv allow` once and every tool is there. Without direnv, use `nix develop`.

The shell also adds a Git hook that refuses a commit containing a key or
password that [Gitleaks](https://gitleaks.io) recognizes.

`make check` runs what CI runs; `make help` lists the parts. To try a change,
start a session with it:

```text
claude --plugin-dir plugin --plugin-dir providers/biff --plugin-dir providers/lux \
  --plugin-dir providers/vox
```

See [TESTING.md](TESTING.md) for the tests and limits, and
[DESIGN.md](DESIGN.md) for the decisions behind the panel.
