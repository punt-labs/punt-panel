# punt-panel

One sidebar for every Punt Labs tool in Claude Code, modeled on OpenCode's.

In a fullscreen terminal wider than 120 columns, tools show in a sidebar on the
right. Anywhere else they share one line above the prompt:

```text
MCP 21 active · Biff 2 unread · Lux connected
```

A press does the same thing in both forms. punt-panel does all the drawing;
tools send it data and answer presses.

## Use

- `/panel` shows or hides the sidebar. Closing it with `✕` counts as hiding.
- Press a heading to fold its section.
- Both choices are saved and survive restarts.

Claude Code places a sidebar nobody asked for only from 144 columns. Between
121 and 143, run `/panel` once; after that it appears from 121 by itself.

## Install

Needs Claude Code 2.1.358 or later.

```text
/plugin marketplace add punt-labs/punt-panel
/plugin install punt-panel@punt-panel
/plugin install punt-panel-biff@punt-panel
/plugin install punt-panel-lux@punt-panel
```

## Add a tool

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

`rows` fill the sidebar. `summary` fills the bar and a folded heading. Always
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
claude --plugin-dir plugin --plugin-dir providers/biff --plugin-dir providers/lux
```

See [TESTING.md](TESTING.md) for the tests and limits, and
[DESIGN.md](DESIGN.md) for the decisions behind the panel.
