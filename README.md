# capy-doctor

A small open-source CLI and GitHub Action that checks a repository's committed Capy setup, `.capy/setup.json`, before it merges.

capy-doctor is an independent community project. It is not affiliated with, endorsed by, or maintained by Capy.

## Why

Capy lets a repository commit its environment setup as `.capy/setup.json`, so setup changes go through review. But Capy reads the file from the setup branch, and ["a change on a branch does nothing until it merges"](https://docs.capy.ai/environment#keeping-setup-in-the-repository). A broken file looks fine in the pull request. After merge, every new machine boots degraded and the agent spends time and tokens repairing it.

capy-doctor reads the file statically in CI, so the mistake fails the pull request instead.

## Use it

Locally, from this repository (it is not on npm yet):

```bash
npx github:udit19199/capy-doctor .
```

In a workflow:

```yaml
name: capy-setup
on:
  pull_request:
    paths: [.capy/**, package.json, "*.lock", "*-lock.*", bun.lockb]
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: udit19199/capy-doctor@main
```

| Option | Action input | Default | Meaning |
|---|---|---|---|
| `[path]` | `path` | `.` | repository root, or the setup file itself |
| `--format text\|json\|github` | | `text` (`github` in the action) | output format; `github` prints workflow annotations |
| `--fail-on error\|warning\|info` | `fail-on` | `error` | lowest severity that fails |
| `--require-setup` | `require-setup` | off | a missing `.capy/setup.json` fails |

Exit code 0 means nothing at or above `--fail-on`, 1 means findings, 2 means bad usage or a path that does not exist or cannot be read. The action also writes a step summary and the outputs `setup-found`, `error-count`, `warning-count` and `info-count`.

```text
$ npx github:udit19199/capy-doctor .
.capy/setup.json:1:1 error CD-SCHEMA-005 Missing required key "startup"; use [] when there are none.
  https://docs.capy.ai/skills
.capy/setup.json:1:1 error CD-SCHEMA-005 Missing required key "commands"; use [] when there are none.
  https://docs.capy.ai/skills
2 errors, 0 warnings, 0 info
```

## Rules

Capy's schema URL (`https://api.capy.ai/schemas/setup.v1.json`) returned 404 when this was written, so every rule comes from Capy's published docs or its built-in `capy-setup` skill, linked below. Errors are what Capy rejects or what breaks a machine; warnings and info are patterns the docs advise against and do not fail by default.

| Rule | Severity | Checks | Source |
|---|---|---|---|
| `CD-SETUP-001` | info, or error with `--require-setup` | no `.capy/setup.json` | [environment](https://docs.capy.ai/environment#keeping-setup-in-the-repository) |
| `CD-JSON-001` | error | not valid JSON; capy-doctor also rejects comments and trailing commas, which the docs never show | [environment](https://docs.capy.ai/environment#keeping-setup-in-the-repository) |
| `CD-SCHEMA-001` | warning | `format_version` missing | [environment](https://docs.capy.ai/environment#keeping-setup-in-the-repository) |
| `CD-SCHEMA-002` | error | `format_version` is not `1` | [environment](https://docs.capy.ai/environment#keeping-setup-in-the-repository) |
| `CD-SCHEMA-003` | error | wrong type, or an entry without a non-empty `name` and `command` | [environment](https://docs.capy.ai/environment#keeping-setup-in-the-repository) |
| `CD-SCHEMA-004` | error | unknown key, with a reason for `vm_size`, `hooks`, `repository`, `branch` | `capy-setup` skill: "unknown keys rejected"; [environment](https://docs.capy.ai/environment#keeping-setup-in-the-repository): machine size and hooks "stay in the app" |
| `CD-SCHEMA-005` | error | `scripts.initialize`, `scripts.refresh`, `startup` or `commands` missing | `capy-setup` skill: the file is `{ "format_version": 1, "scripts": { "initialize", "refresh" }, "timeouts"?, "startup": [], "commands": [] }` ([skills](https://docs.capy.ai/skills)) |
| `CD-TIME-001` | error | `timeouts.initialize` or `timeouts.refresh` outside 60 to 3600 | [environment](https://docs.capy.ai/environment#the-two-setup-phases) |
| `CD-TIME-002` | error | entry `timeout` outside 1 to 3600 | [environment](https://docs.capy.ai/environment#the-two-setup-phases) |
| `CD-PORT-001` | error | `port` not an integer from 1 to 65535 | [environment](https://docs.capy.ai/environment#startup) |
| `CD-PORT-002` | error | port reserved for Capy: 8090, 8484, 8485, 49983, 61000 to 61999 | [machines](https://docs.capy.ai/machines#previews) |
| `CD-PORT-003` | error between startup entries, warning between a startup entry and a command | two entries declare one port | [environment](https://docs.capy.ai/environment#startup) |
| `CD-PORT-004` | error | declared `port` differs from `--port`, `-p` or `PORT=` in the command | [environment](https://docs.capy.ai/environment#startup): an entry "is ready once that port is listening" |
| `CD-NAME-001` | warning | duplicate startup or command name | [environment](https://docs.capy.ai/environment#commands): Capy launches commands by name |
| `CD-REPO-001` | error, or warning when its folder is missing too | a script the setup runs (`bash x.sh`, `./x.sh`, `python3 x.py`, `docker compose -f x.yml`) is not in the repository; paths under `.gitignore` entries and build output folders such as `dist` and `.venv` are skipped | [environment](https://docs.capy.ai/environment#how-scripts-execute): scripts run from the repository directory |
| `CD-REPO-002` | warning | install with a package manager whose lockfile the repository does not have | [environment](https://docs.capy.ai/environment#initialize) |
| `CD-REPO-003` | warning | `pnpm test`, `npm run x` and the like name a script root `package.json` lacks | [environment](https://docs.capy.ai/environment#commands): "keep commands executable" |
| `CD-REPO-004` | warning | JavaScript repository whose inline `initialize` installs nothing | [environment](https://docs.capy.ai/environment#initialize) |
| `CD-SECRET-001` | error | token, private key or password URL written into the file | [secrets](https://docs.capy.ai/secrets); `capy-setup` skill: "No secrets in scripts, ever" |
| `CD-START-001` | warning | install, build or migrate in a startup entry | [environment](https://docs.capy.ai/environment#startup) |
| `CD-START-002` | warning | `nohup`, a backgrounding `&`, or a sleep loop in a startup entry | [environment](https://docs.capy.ai/environment#startup) |
| `CD-START-003` | warning | a startup entry that looks like a server but declares no `port` | [environment](https://docs.capy.ai/environment#startup) |
| `CD-LIFE-001` | warning | a phase script that starts a dev server | `capy-setup` skill: "A phase never starts a server" ([skills](https://docs.capy.ai/skills)) |
| `CD-LIFE-002` | info | `refresh` repeats a heavy step from `initialize` without a skip check | [environment](https://docs.capy.ai/environment#refresh) |
| `CD-CMD-001` | info | root `package.json` has `test`, `lint` or `typecheck` and no command runs it | [environment](https://docs.capy.ai/environment#commands) |

Docs read on 10 December 2026.

## Limits

capy-doctor reads files; it never runs setup commands, calls Capy or GitHub, or sends anything over the network. It reads `.capy/setup.json`, root `package.json` and lockfiles, and checks that referenced files exist; it does not follow scripts into other scripts, and it stays quiet about commands after a `cd` rather than guess. It cannot tell you a script works on a Capy machine: for that, ask Capy for a test build from the branch.

## Develop

```bash
npm ci
npm run typecheck
npm test
npm run build   # dist/ is committed for the action
```

The product brief is in [BRIEF.md](BRIEF.md).
