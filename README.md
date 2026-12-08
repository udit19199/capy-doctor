# capy-doctor

capy-doctor is an independent static validator for the Capy environment setup a repository commits to `.capy/setup.json`. It runs locally and is meant to gate pull requests so a bad setup change fails before it merges and activates.

This repository is an early Rust scaffold, not v1. It parses the setup file's JSON, checks that the root is a JSON object, checks `format_version`, and warns about unknown top-level keys. It does not validate field types, ranges, or entry shapes, and it never executes setup commands or uses the network.

## What works today

- Finds `.capy/setup.json` from a repository root or accepts the file path directly, provided the file is a regular UTF-8 file of at most 1 MiB and neither `.capy` nor `.capy/setup.json` is a symlink.
- Reports JSON that cannot be parsed (`CD-JSON-001`) with a one-based line and column; the run stops there because nothing past a parse error can be checked.
- Reports a non-object JSON root (`CD-SCHEMA-003`) as an error.
- Reports a missing `format_version` (`CD-SCHEMA-001`) as a warning and keeps checking; it does not synthesize a version, so a run with no other findings exits `0`.
- Reports a present `format_version` that is not the integer `1` (`CD-SCHEMA-002`) as an error.
- Reports unknown top-level keys (`CD-SCHEMA-004`) as a warning, or as an error under `--strict`.
- Prints text, JSON, or GitHub Actions annotation output.
- Uses the documented exit codes.

Everything else in [BRIEF.md](BRIEF.md) — the rest of the check catalog, repository scanning, lifecycle heuristics, the GitHub Action, and release packaging — is roadmap, not implemented yet.

## Usage

From a checkout:

```bash
cargo run -- .
```

The scaffold is not distributed yet, so there is no install step. A release build produces the same CLI:

```bash
cargo build --release
./target/release/capy-doctor .
```

Validate a direct setup file path:

```bash
cargo run -- .capy/setup.json
```

Machine-readable output:

```bash
cargo run -- . --format json
```

GitHub Actions annotations:

```bash
cargo run -- . --format github
```

Fail when the setup file is missing, treat warnings as failures, or reject unknown keys:

```bash
cargo run -- . --require-setup
cargo run -- . --fail-on warning
cargo run -- . --strict
```

## CLI contract

| Argument | Meaning | Default |
|---|---|---|
| `path` | repository root, or the path to `.capy/setup.json` | `.` |
| `--format text\|json\|github` | output format | `text` |
| `--fail-on error\|warning\|info` | minimum severity that fails the run | `error` |
| `--require-setup` | a missing `.capy/setup.json` is a failure | off |
| `--strict` | unknown top-level keys become errors | off |

Passing anything other than a repository root or a path to `.capy/setup.json` beneath it is an operational failure. So is a setup file that is not a regular UTF-8 file, exceeds 1 MiB, or is reached through a symlinked `.capy/setup.json` or `.capy` directory.

## Exit codes

| Code | Meaning |
|---:|---|
| `0` | nothing at or above the `--fail-on` threshold; also a missing setup file unless `--require-setup` is set |
| `1` | findings at or above the `--fail-on` threshold |
| `2` | operational failure: bad path, refused or unreadable input, invalid CLI usage, or internal error |

Invalid JSON is a validation finding, so it exits `1`, not `2`. Operational failures exit `2` and print one safe reason on stderr; they never echo the target path or file contents.

## Output formats

`text` prints one finding per line with its rule ID.

`json` prints a single envelope on stdout:

```json
{
  "setupFound": true,
  "findings": [
    {
      "ruleId": "CD-SCHEMA-001",
      "severity": "warning",
      "message": "missing format_version; Capy expects format_version 1",
      "file": ".capy/setup.json",
      "line": 1,
      "column": 1
    }
  ]
}
```

`setupFound` reports whether the target setup file exists. Each finding carries `ruleId`, a lowercase `severity` (`error`, `warning`, or `info`), a `message`, and a `file`, plus `line` and `column` when a location is known; coordinates are omitted when unknown.

GitHub has no `info` annotation level, so `github` output renders info findings as `::notice`. Text and JSON output keep the name `info`.

`github` prints workflow annotations that GitHub renders on the pull request:

```text
::warning file=.capy/setup.json,title=CD-SCHEMA-001,line=1,col=1::missing format_version; Capy expects format_version 1
```

## Checks implemented

| Rule | Severity | What it checks |
|---|---|---|
| `CD-SETUP-001` | error | `--require-setup` was given but `.capy/setup.json` is missing |
| `CD-JSON-001` | error | `.capy/setup.json` cannot be parsed as JSON |
| `CD-SCHEMA-001` | warning | top-level `format_version` is missing; the validator warns and does not synthesize a version |
| `CD-SCHEMA-002` | error | `format_version` is present but is not the integer `1` |
| `CD-SCHEMA-003` | error | the JSON root is not an object |
| `CD-SCHEMA-004` | warning (`error` with `--strict`) | unknown top-level keys |

Warnings and info findings do not fail the run unless `--fail-on` says they should. No current rule emits an info finding, so `--fail-on info` behaves like `--fail-on warning` until one does.

This table is the whole implemented check set, not a sample of a larger validator. The scaffold parses JSON and inspects only the root object and top-level keys; it does not validate documented field types, ranges, or startup and command entry shapes.

## Safety

Validation reads the target setup file only. It does not execute setup commands, start servers, install packages, read repository scripts, call the Capy or GitHub APIs, use tokens, or send anything over the network. Nothing is uploaded and there is no telemetry.

The input checks are a guard against files that cannot be reviewed or trusted to parse, not a security boundary: the repository is read without locking or snapshotting, so a file changed while the validator runs is not detected.

## Development

Requires a stable Rust toolchain. The crate uses edition 2024.

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --all-targets
```

CI runs the same three commands on Ubuntu with read-only repository permissions. Integration tests in `tests/cli.rs` exercise the CLI contract against fixtures created in temporary directories; they need no network and leave the repository untouched.

## Status and roadmap

Only the thin subset above is implemented. The exact product brief and the planned v1 slices are in [BRIEF.md](BRIEF.md), which remains the roadmap: the rest of the static structural checks, a bounded repository scanner, lifecycle heuristics, GitHub Action packaging, and a release are still to come.

capy-doctor is an independent community project. It is not affiliated with, endorsed by, or maintained by Capy.
