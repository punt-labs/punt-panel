# Add a tool to the panel

A tool sends the panel a section of data. The panel draws it, and chooses
between the sidebar and the bar. A tool is never told which one is on screen.

## A section

[`plugin/types/index.d.ts`](../plugin/types/index.d.ts) is the full contract.

| Field | What it is |
| --- | --- |
| `id` | 1 to 32 lowercase letters, digits and dashes |
| `title` | The heading, at most 16 columns |
| `rows` | The lines in the sidebar. Past 8, the panel says how many more there are |
| `summary` | The text in the bar and beside a folded heading |
| `action` | What a press on the summary does in the bar. Optional |

A row has `left` text and may have `right` text, a status `dot`, and an `action`
that makes it pressable. `isNested` marks a name in a list under the row above.
Text may have a `tone`: `normal`, `muted`, `warning`, `success` or `error`. The
panel picks the color.

Always send both `rows` and `summary`. The panel removes control characters and
holds at most 12 sections.

## In Claude Code

List `punt-panel@punt-labs` under `dependencies` in the tool's `plugin.json`.
The part after the `@` is the marketplace, which a mod in the same marketplace
can leave out. Then send a section whenever something changes, and answer its presses:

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

- **`put` answers `{ isShown, reason }`.** When `isShown` is false, send the
  section again later.
- **When the tool cannot reach its own service,** call
  `$.panel.unavailable({ id, title })`. The next `put` ends it.
- **To take the section away,** call `$.panel.remove({ id })`.
- **Send one section at a time.** Wait for a `put` before the next, or a slow one
  can replace a newer one.

The Biff, Lux, Vox and Quarry mods in `providers/` are working examples.

## In Pi

Sections travel on Pi's local event bus. Send yours at startup, and again each
time `punt-panel:ready` arrives, which is the panel asking for it:

| Event | Data | Effect |
| --- | --- | --- |
| `punt-panel:section` | `{ session, section }` | Adds or replaces the section |
| `punt-panel:section` | `{ session, id }` | Removes it |

`session` is `ctx.sessionManager.getSessionId()`. The panel ignores a message for
another session, and one that is malformed. `section` has the fields above, but
Pi does not send presses, so an `action` has no effect.
