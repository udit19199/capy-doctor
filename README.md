# capy-doctor

capy-doctor is a planned open-source CLI and GitHub Action that validates `.capy/setup.json` before a bad Capy environment setup change merges.

It is not built yet. This repository currently contains the product brief and the intended public design.

## Why

Capy lets a repository commit its environment setup as `.capy/setup.json`. That makes setup reviewable in pull requests, but Capy only activates the file after it reaches the configured branch. A bad setup change can look fine in a PR and only fail after merge, when later cloud machines pay for it.

The goal is a small static checker that runs locally and in CI:

```bash
npx capy-doctor .
```

Planned GitHub Action:

```yaml
- uses: actions/checkout@v5
- uses: udit19199/capy-doctor@v1
  with:
    path: .
    fail-on: error
```

## Planned checks

The first version is planned to catch:

- malformed or unsupported setup files
- timeouts outside Capy's documented ranges
- invalid, duplicate, or Capy-reserved ports
- install, build, or migration work placed in `startup`
- dev servers that do not declare their readiness port
- `nohup`, backgrounded servers, and manual readiness polling
- package-manager mismatches
- referenced scripts or package scripts that do not exist
- secret-looking values committed into setup
- setup work repeated in the wrong lifecycle phase

## What it will not do

The first version will not execute setup commands, call the Capy API, repair files automatically, use an LLM, score general agent readiness, or validate Cursor, Copilot, or devcontainer setup formats.

## Status

Nothing here is working software yet. The exact product brief is in [BRIEF.md](BRIEF.md).

capy-doctor is an independent community project. It is not affiliated with, endorsed by, or maintained by Capy.
