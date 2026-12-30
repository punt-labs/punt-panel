# Contributing to punt-panel

[docs/WORKFLOW.md](docs/WORKFLOW.md) has the steps from backlog to release, and
[TESTING.md](TESTING.md) says what each check proves.

## Setup

You need [Nix](https://nixos.org). With [direnv](https://direnv.net) too, run
this once and every tool is there whenever you enter the folder:

```bash
direnv allow
```

Without direnv, open the shell yourself:

```bash
nix develop
```

The shell adds a Git hook that refuses a commit containing a key or password
that [Gitleaks](https://gitleaks.io) recognizes.

## Quality Gates

Run everything CI runs before each commit:

```bash
make check
```

Check the code without running it:

```bash
make check-lint
```

Run every test:

```bash
make check-test
```

Lint the Markdown:

```bash
make docs
```

Fix the formatting:

```bash
make format
```

List every target:

```bash
make help
```

## Try a Change

Start a Claude Code session with the mods from your checkout:

```bash
claude --plugin-dir plugin --plugin-dir providers/biff --plugin-dir providers/lux --plugin-dir providers/vox --plugin-dir providers/quarry
```

Or a Pi session:

```bash
pi -e .
```
