# punt-panel design system

How a tool's section in punt-panel looks, reads and behaves. Use it to add a
section or to review one. [ADDING-A-TOOL.md](ADDING-A-TOOL.md) has the API calls and a
complete section to copy.

punt-panel is the terminal form of every Punt Labs product. Lux applets are the
window form. Both show the same state in the same words. Where a section differs from
this guide, the guide is what to build.

## Principles

1. **The tool says what is true. The panel decides how it looks.** A tool sends
   text, tones and actions. It never sends a color, a width or a position, and is
   never told which form is on screen.
2. **A toggle can be clicked, and shows its command.** The left side says the
   current state. The right side names the slash command for the same setting. A
   person learns the command by using the panel.
3. **Once is enough.** A click takes effect. Nothing asks "are you sure?" and
   nothing needs a second switch.
4. **Words first, color second.** Every state is readable without color.
5. **Quiet until it matters.** Most text is muted. A brighter tone means the
   person may want to look.
6. **Never guess.** When a tool cannot reach its service, the section says so. It
   does not show old state as if it were current.

## Two forms

| | Sidebar | Bar |
| --- | --- | --- |
| Where | Beside the conversation | One line above the prompt |
| When | Fullscreen, more than 120 columns, not hidden. Pi also needs enough height | Every other time |
| Shows | Heading and rows | Title and summary |
| Size | 42 columns with its border, 37 for text | One line, never a second |

Always send both `rows` and `summary`. The summary also appears beside a folded
heading, so it must make sense without the rows.

When the bar is too narrow, the panel drops whole sections, the least urgent
first. A section is as urgent as the tone of its summary or of its most urgent
dot: error, then warning, then normal, then success and muted.

## A section

```text
▼ Biff
• claude:tty31               2 unread
  Wake on                  /biff:wake
  21 sessions online            20:56
```

![Biff, Lux and Vox in the sidebar on a dark terminal](assets/panel-dark.png)

![The same three sections on a light terminal](assets/panel-light.png)

Real sections, on a dark and on a light terminal.

- **Copy:** headings, names and switches have the strongest color. Counts and
  commands are muted. Wake stands out while it is on. Commands line up on the right.
- **Change:** `Notify` can be clicked but shows no command. Lux has no Wake row.

| Part | Rule |
| --- | --- |
| Heading | The product's name, at most 16 columns, in bold. A press folds it |
| First row | Who or what is connected, in bold, with a status dot |
| Toggles | Next, one to a row. Wake is always the first toggle. When being on is itself the connection, as for Quarry, that toggle is the first row |
| Counts | Last, muted |
| Names in a list | Nested under the row that counts them. Long names wrap; other rows are cut with `…` |
| Length | At most 8 rows. After that the panel shows 7 and says how many more |

Sections appear in a fixed order: MCP, Biff, Lux, Vox, Quarry, then the others by
name. The panel holds 12.

## Toggles and commands

```text
  Voice on                  /vox:mute
```

- **The whole row is the button.** The hover background covers it from edge to
  edge.
- **The left side is the state now,** not what a click would do: `Voice on`, never
  `Turn voice off`.
- **The right side is the command for the same setting,** muted, with
  the plugin's prefix: `/vox:mute`, never `/mute`.
- **When on and off are two commands, show the one that applies now.** `Voice on`
  shows `/vox:mute`. `Voice off` shows `/vox:unmute`.
- **Show only a command that is installed.** Otherwise leave the right side empty.
- **The click and the command save the same choice.** A command may also take the
  value, as in `/biff:wake off`.
- **The row changes at once.** If the tool refuses, it goes back and says why.
- **More than two values** go round in a fixed order: `Notify off`, `Notify on`,
  `Notify continuous`.
- **A row that cannot be clicked has no hover background.**

## Wake

Wake lets a product start the agent when it is idle. Each product has one Wake
switch. It covers everything of that product that could start the agent.

| State | Left | Tone | In the summary |
| --- | --- | --- | --- |
| On | `Wake on` | warning | adds `· wake` |
| Off | `Wake off` | muted | nothing |
| On, and the host does not say if it can arrive | `Wake on`, then a nested row `Not known if it can arrive` and what to check | warning | adds `· wake` |
| On, but cannot arrive | `Wake on`, then a nested row with the reason and the fix | error | adds `· wake failed` |
| Not known | No row | | nothing |

- `Wake on` uses the warning tone because the agent may act, and cost money,
  without being asked.
- The right side shows `/<product>:wake`.
- Wake says nothing about other switches. Vox's Notify does not need it, and a
  hook that runs at the end of a turn is not Wake.
- Unread mail and waiting input are shown whether Wake is on or off.

## Tone and color

A tool picks a tone for its meaning. The panel picks the color.

| Tone | Means | On the dark theme | Contrast |
| --- | --- | --- | --- |
| `normal` | The fact itself | `#ffffff` | 18.4 |
| `muted` | Detail, commands, counts, things that are off | `#808080` | 4.7 |
| `warning` | Worth a look: unread, Wake on, reconnecting | `#f5a742` | 9.2 |
| `success` | Working. Used for dots | `#9ee77a` | 12.4 |
| `error` | Broken, and it will not mend by itself | `#e06c75` | 5.8 |

Contrast is measured on OpenCode's background, `#141414`. All five pass 4.5.

In Claude Code, on every theme, `normal` text is drawn in the terminal's own text
color, which is near white on a dark terminal and black on a light one. Claude Code
can be on its dark theme while the terminal is light, as when Lux changes to Light.
Under the pointer the text has the theme's own color, because the background there
does too.

On every other theme the panel uses the host's own colors, so light, colorblind
and ANSI themes keep the colors the person chose. In Claude Code these are
`inactive`, `warning`, `success` and `error`, with `text` only under the pointer.

**Dots** say whether the thing named in the row is working: success, warning or
error, and muted for something switched off or still connecting. Put one on the
first row, or on every row of a list like MCP. The word beside a dot must say the
same thing.

## Words

| Use | Not |
| --- | --- |
| `Wake on`, `Wake off` | `Wake: true`, `Wake enabled` |
| `2 unread` | `Unread messages: 2` |
| `1 scene`, `2 scenes` | `1 scene(s)` |
| `No scenes` | An empty section |
| `Connected` | `OK`, `Ready` |
| `Unavailable. Reconnecting…` | `Error 111` |
| `/biff:wake` | `/wake` |

- Start each row with a capital, except names and counts. No full stop at the end.
- Say what the person knows. Name a thing as its own product names it.
- Times are 24-hour, `20:56`.
- An error row says what is wrong in words. Never show an address, a key or a
  message's content.

## States

| State | What the section shows |
| --- | --- |
| Starting | Nothing, until the first answer |
| Working | Its rows |
| Nothing to show | `No scenes`, or the like, muted |
| Cannot reach its service | `Unavailable. Reconnecting…`, worded by the panel |
| Switched off in this folder | How to turn it on, as a command |
| Broken part | The row stays, with the reason nested under it in the error tone |

Keep trying for as long as the session lasts. Wait half a second after the first
failure and double it, up to 30 seconds. Recover without being asked.

## How fresh

- **A click, or anything done in this session:** at once.
- **A change made elsewhere:** within 30 seconds, and sooner when it is cheap to
  look. Biff looks at the mailbox every 2 seconds.
- Send a section only when it changed, and one at a time.

## What is saved

The panel saves whether the sidebar is shown and which sections are folded. Both
survive restarts. The tool saves its own settings; the panel keeps no copy.

## Hosts

| | Claude Code | Pi |
| --- | --- | --- |
| Sections | MCP, Biff, Lux, Vox | MCP, Biff, Lux |
| Headings fold on a click | Yes | Yes |
| Toggles change on a click | Yes | Not yet. Use the command shown |
| Cost | Shown | Not shown |
| Biff's online count | With the time it was taken | Live, without a time |
| `/punt-panel show` and `hide` | Yes | Yes |

## One product in both forms: Vox

| | punt-panel section | Lux control panel | Lux player |
| --- | --- | --- | --- |
| For | A glance and quick toggles | All the settings | Choosing and playing music |
| Opens from | Always there | `Projects ▸ <repo> ▸ Vox` | `Services ▸ <computer> ▸ Vox Player ▸ Music` |
| Notify | `Notify on`, press to change | `Off`, `On`, `Continuous` | |
| Voice | `Voice on` with `/vox:mute` | `Off`, `On` | |
| Speaker and engine | `adam` and `ElevenLabs v3`, to read | Provider, model and speaker, to change | |
| Music | `Music on` with `/vox:music` | | Albums, tracks, pause, next, previous |
| Wake | None. Vox never starts an idle agent | None | None |

Each setting comes from Vox and has the same name and values wherever it appears.
`Voice off` still plays chimes. `Notify off` is silent.

## Before you ship a section

- [ ] It makes sense in the sidebar, folded, and in the bar.
- [ ] Every toggle can be clicked and shows its command.
- [ ] The click and the command do the same, and the choice survives a restart.
- [ ] Nothing asks for confirmation or needs a second switch.
- [ ] Wake follows the table above, or the product cannot start the agent.
- [ ] It reads correctly with color turned off.
- [ ] Stopping the service shows `Unavailable`, and starting it brings the
      section back.
- [ ] The words match the product's Lux applets.
