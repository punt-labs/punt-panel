# punt-panel

> One sidebar for Punt Labs tools in Claude Code and Pi.

[![License](https://img.shields.io/github/license/punt-labs/punt-panel)](LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/punt-labs/punt-panel/test.yml?branch=main&label=CI)](https://github.com/punt-labs/punt-panel/actions/workflows/test.yml)

punt-panel shows the state of your Punt Labs tools beside the conversation:
unread Biff mail, Lux scenes, Vox speech and music, and what Quarry has indexed.
In a wide fullscreen terminal it is a sidebar on the right. Anywhere else it is
one line above the prompt. Its look follows [OpenCode](https://opencode.ai)'s sidebar.

**Platforms:** macOS, Linux

## Quick Start

You need Claude Code 2.1.358 or later. Add the Punt Labs marketplace:

```text
/plugin marketplace add punt-labs/claude-plugins
```

Install the panel:

```text
/plugin install punt-panel@punt-labs
```

Then install a section for each tool you use.

Biff:

```text
/plugin install punt-panel-biff@punt-labs
```

Lux:

```text
/plugin install punt-panel-lux@punt-labs
```

Vox:

```text
/plugin install punt-panel-vox@punt-labs
```

Quarry, from the next release:

```text
/plugin install punt-panel-quarry@punt-labs
```

Load them into the session you are in:

```text
/reload-plugins
```

## Features

- **Two forms** --- a sidebar in a fullscreen terminal wider than 120 columns, one line anywhere else
- **Switches** --- press a row to change the tool's own setting
- **Saved choices** --- hiding the sidebar and folding a section survive restarts
- **Outages** --- a tool that cannot be reached is marked, and the panel keeps trying
- **Themes** --- OpenCode's colors on the dark theme, Claude Code's own on every other

## What It Looks Like

The sidebar:

```text
Context
202,080 tokens
20% used
$1.03 spent

▶ MCP (21 active)

▼ Biff
• claude:tty31               2 unread
  Wake on                  /biff:wake
  21 sessions online            20:56

▼ Lux
• Connected
  1 scene
    Build results

▼ Vox
• adam                  ElevenLabs v3
  Notify off
  Voice on                  /vox:mute
  Music off                /vox:music

▼ Quarry
• Quarry on   /quarry:quarry disable
  claude                  3 memories
  punt-labs              3 documents
  Indexed                 3 days ago
```

The bar:

```text
MCP 21 active · Biff 2 unread · wake · Lux 1 scene · Vox voice on · Quarry 3 memories · 3 documents
```

## Commands

| Command | What it does |
| --- | --- |
| `/punt-panel show` | Shows the sidebar |
| `/punt-panel hide` | Hides the sidebar and shows the bar |

Closing the sidebar with `✕` counts as hiding it. Press a heading marked `▼` or
`▶` to fold or expand its section.

Claude Code places a sidebar nobody asked for only from 144 columns. Between
121 and 143, run `/punt-panel show` once. After that it appears by itself.

## Sections

| Section | Shows | A press |
| --- | --- | --- |
| Context | Tokens, how full the context is, and Claude Code's estimate of the cost | Nothing |
| MCP | Servers, those with trouble first | Nothing |
| Biff | Unread mail, whether mail wakes the session, and who is online | Opens the inbox, or turns Wake on or off |
| Lux | Whether the display answers, and this session's scenes | Nothing |
| Vox | The voice, and the Notify, Voice and Music switches | Changes the switch |
| Quarry | Whether Quarry is on, the agent's memories, and the repository's indexed documents | Turns Quarry on or off |

[Biff](providers/biff/README.md), [Lux](providers/lux/README.md),
[Vox](providers/vox/README.md) and [Quarry](providers/quarry/README.md) each have a page with the details.

## Pi Preview

The panel also runs in Pi, as a preview. From a checkout of this repository:

```bash
pi -e .
```

It shows this conversation's Biff mailbox and Lux connection when their Pi
extensions are installed. An older extension that does not report its status
shows as unavailable, not as empty. There is no Vox section in Pi.

- `/punt-panel show` and `/punt-panel hide` work as in Claude Code.
  `/punt-panel` alone says which one is saved.
- Headings fold, and both choices are saved, as in Claude Code. Rows cannot be
  pressed and no cost is shown.
- The sidebar and bar follow Pi's theme. On the built-in dark theme they use
  OpenCode's colors. A space separates the sidebar from the model name.
- Biff's online count updates without showing a clock. If the roster check
  fails, the count disappears until a successful refresh.
- The panel shows `/biff:wake` and `/lux:wake` only when the installed Pi
  extensions register them. Older extensions may show the wake setting without
  a command hint. The panel never changes wake, connects a tool or reads mail.
- The `% cached` line describes the latest assistant prompt.
- MCP counts are registered tools, not a connection check. Use `/mcp` for that.
- Regular mode, and a terminal too short for every section, get the bar. If Pi
  cannot supply its layout, the panel says so once and uses the bar.

## Documentation

[Design System](docs/DESIGN-SYSTEM.md) |
[Add a Tool](docs/ADDING-A-TOOL.md) |
[Design](DESIGN.md) |
[Testing](TESTING.md) |
[Contributing](CONTRIBUTING.md) |
[Changelog](CHANGELOG.md)

## License

MIT
