# capy-doctor product brief

Status: roadmap. A Rust scaffold implements a thin subset (see [README.md](README.md)); the rest of this brief is planned.

Date: 8 December 2026

## TLDR

capy-doctor is a planned open-source CLI and GitHub Action that statically validates `.capy/setup.json` against Capy's documented environment semantics and the repository it configures. It should fail pull requests before bad setup activates and burns cloud machine time.

The strongest evidence is structural, not a large public complaint wave:

- Capy says environment setup is its highest-leverage configuration.
- committed setup changes do nothing until they merge;
- bad setup degrades the machine and makes the agent repair it manually, costing time and tokens;
- there is no public setup API;
- Capy's existing validation happens on a machine inside Capy, not statically in PR CI;
- no Capy-specific static validator or GitHub Action was found.

The biggest product risks are adoption, schema uncertainty, naming confusion, and noisy heuristic checks.

## 1. Product definition

capy-doctor is an open-source static validator for committed Capy environment files that checks `.capy/setup.json` in local development and PR CI before broken setup wastes cloud machine time.

It is not a general Capy configuration checker. The first version focuses only on the committed setup file.

## 2. User pain and evidence

### The core pain

A repository can encode Capy setup in `.capy/setup.json` so changes go through pull request review. Capy reads the active file from the configured branch, not from the PR branch:

> "A change on a branch does nothing until it merges."

Source: [Capy environment docs](https://docs.capy.ai/environment)

So the dangerous workflow is:

1. a user edits `.capy/setup.json` in a pull request;
2. normal CI can validate the application code, but nothing validates the Capy setup semantics;
3. the pull request merges;
4. only then does the new setup version activate;
5. later Capy machines boot with broken or degraded setup;
6. the agent spends time and tokens repairing the environment or guesses without verification.

### Primary Capy evidence

From [Capy environment docs](https://docs.capy.ai/environment):

- setup is "the highest-leverage configuration in Capy";
- if the agent cannot run tests, it "guesses and you find out in CI";
- failed setup does not stop the machine;
- the machine comes up degraded;
- the agent usually repairs it manually;
- "that self-repair costs you time and tokens on every machine."

From [Capy skills docs](https://docs.capy.ai/skills):

- the built-in `capy-setup` skill "sets up, repairs, or audits" project setup by testing commands on a machine.

That is validation by execution inside Capy. Useful, but different from static pre-merge validation.

From [Capy API migration docs](https://docs.capy.ai/api-reference/migration):

- setup and snapshots remain app-only;
- there is no public replacement setup API.

So an API-based validator is not currently possible.

### Schema evidence

The docs example points to:

```text
https://api.capy.ai/schemas/setup.v1.json
```

Direct checks on 8 December 2026 returned 404 for that URL and nearby variants. This means the first version must not claim to validate against an official public schema. It has to be a documented partial validator, with explicit provenance.

### Evidence real users commit setup files

GitHub code search on 8 December 2026 surfaced at least 11 unique public repositories with `.capy/setup.json`, including:

- [fastrepl/anarlog](https://github.com/fastrepl/anarlog)
- [xmtp/libxmtp](https://github.com/xmtp/libxmtp)
- [cmnord/jep](https://github.com/cmnord/jep)
- [premxai/Norinotes](https://github.com/premxai/Norinotes)
- [swarajban/florida](https://github.com/swarajban/florida)
- [luinbytes/luinbytes.dev](https://github.com/luinbytes/luinbytes.dev)

All fetched examples used `format_version: 1`, `initialize`, and `refresh`. Several had substantial real setup logic. One used `startup[].timeout`, useful real-world evidence while the official schema is unavailable.

This proves real usage exists. It does not prove large adoption. Treat adoption as a validation risk.

### Adjacent pain evidence

The general pain is strong across agent platforms.

In [Cursor cloud-agent lifecycle confusion](https://forum.cursor.com/t/cloud-agent-start-script-not-blocking/158583):

- the user needed database seeding finished before the agent started;
- `start` ran detached;
- Cursor staff explained that blocking setup belonged in `install`;
- the user worried unreliable environment setup would make them spend more time validating agent work than the work saved.

In [Codex Cloud setup-cache issue](https://github.com/openai/codex/issues/6604):

- full setup reran despite caching;
- a simple change took more than 10 minutes;
- another user called the workflow probably unusable and moved to EC2.

Similar reports exist across Cursor, Codex, Copilot, devcontainers, and Claude Code: missing tools, wrong lifecycle phase, repeated setup, missing services, wrong branch or file behavior, and agents unable to test.

### Evidence assessment

| Claim | Strength |
|---|---|
| Agent environment setup mistakes waste real time | strong |
| Agents need working tests and services to verify work | strong |
| Lifecycle confusion is common across agent platforms | strong |
| Capy considers setup central and costly when broken | strong |
| Independent public complaints specifically about Capy setup | weak or sparse |
| Real users commit `.capy/setup.json` | medium |
| Users will pay for a standalone validator | unproven |
| Users will run a free open-source validator in CI | plausible, needs validation |

## 3. Target user and non-target user

### Target user

A developer or small team that:

- uses Capy cloud agents;
- commits `.capy/setup.json`;
- wants setup changes reviewed like code;
- uses GitHub pull requests and CI;
- cares about machine time, snapshot reliability, and agent verification;
- prefers deterministic local tooling over another hosted dashboard.

Especially relevant for:

- polyglot or complex repositories;
- repositories with databases or dev servers;
- monorepos;
- teams where more than one person can edit setup;
- heavy Capy users running many threads, subagents, or reviews.

### Explicit non-target user

Not for:

- Capy users who configure setup only in the app and never commit `.capy/setup.json`;
- users looking for a generic agent readiness score;
- users of Cursor, Copilot, Codex, or devcontainer setup formats;
- users expecting hosted dashboards or team analytics;
- users expecting automatic repair;
- users who want AI-generated environment advice;
- enterprise compliance or security scanning as the primary need.

## 4. Exact v1 workflow

### Local CLI

The scaffold has no published distribution yet; from a checkout the examples run as `cargo run -- .`, `cargo run -- . --format json`, and so on.

```bash
capy-doctor .
```

Machine-readable output:

```bash
capy-doctor . --format json
```

GitHub annotation format:

```bash
capy-doctor . --format github
```

Require a committed setup file:

```bash
capy-doctor . --require-setup
```

Treat warnings as failing:

```bash
capy-doctor . --fail-on warning
```

Strict mode for unknown fields:

```bash
capy-doctor . --strict
```

### Inputs

| Input | Meaning | Default |
|---|---|---|
| path | repository root or direct path to `.capy/setup.json` | `.` |
| `--format text\|json\|github` | output format | `text` |
| `--fail-on error\|warning\|info` | minimum severity that fails | `error` |
| `--require-setup` | missing `.capy/setup.json` fails | false |
| `--strict` | unknown fields become errors | false |

### Config file

No config file in v1.

The tool should stay narrow. Most heuristic findings are warnings or info and do not fail by default, so users do not need rule suppression yet. If real usage proves suppression is necessary, add `--ignore RULE_ID` or a small config file later.

### GitHub Action

Planned, not implemented in the scaffold or released.

```yaml
name: capy-setup

on:
  pull_request:
    paths:
      - .capy/setup.json
      - package.json
      - pnpm-lock.yaml
      - package-lock.json
      - yarn.lock
      - bun.lock
      - bun.lockb

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: udit19199/capy-doctor@v1
        with:
          path: .
          fail-on: error
```

### Action inputs

| Input | Default |
|---|---|
| `path` | `.` |
| `fail-on` | `error` |
| `require-setup` | `false` |
| `strict` | `false` |

### Action outputs

| Output | Meaning |
|---|---|
| `setup-found` | whether `.capy/setup.json` was found |
| `error-count` | number of error findings |
| `warning-count` | number of warning findings |
| `info-count` | number of info findings |

### PR annotations

v1 should emit GitHub workflow annotations:

```text
::error file=.capy/setup.json,line=4,col=9::...
::warning file=.capy/setup.json,line=11,col=5::...
```

GitHub has no `info` annotation level. Info findings should render as `::notice`, while text and JSON output keep the name `info`. The scaffold already follows that mapping.

It should also write a GitHub step summary.

No sticky PR comments in v1. No SARIF upload in v1.

### Exit codes

| Code | Meaning |
|---:|---|
| `0` | no findings at or above `--fail-on`, or no setup file unless `--require-setup` is set |
| `1` | validation findings at or above `--fail-on` |
| `2` | operational failure: bad path, unreadable input, bad CLI usage, or internal error |

Invalid JSON in `.capy/setup.json` is a validation error, so exit `1`, not `2`.

## 5. Exact v1 check catalog

Validation types:

- syntax: JSON parsing;
- schema: documented structure, types, and ranges;
- repo: static cross-check against files in the repository;
- heuristic: pattern-based judgement grounded in Capy's documented advice.

| Rule | Severity | Type | What it checks | False-positive risk |
|---|---|---|---|---|
| `CD-JSON-001` | error | syntax | `.capy/setup.json` is not valid JSON | low |
| `CD-SCHEMA-001` | warning | schema | `format_version` missing | low |
| `CD-SCHEMA-002` | error | schema | `format_version` present but not `1` | low |
| `CD-SCHEMA-003` | error | schema | documented fields have wrong types, or startup and command entries miss `name` or `command` | low |
| `CD-SCHEMA-004` | warning | schema | unknown or misplaced keys such as `vm_size`, repository identity, or branch identity | medium |
| `CD-TIME-001` | error | schema | `timeouts.initialize` or `timeouts.refresh` outside the documented 60 to 3600 seconds | low |
| `CD-TIME-002` | error | schema | startup `timeout`, when present, outside the documented 1 to 3600 seconds | low |
| `CD-PORT-001` | error | schema | port is not an integer in 1 to 65535 | low |
| `CD-PORT-002` | error | schema/static | Capy-reserved port used: 8090, 8484, 8485, 49983, or 61000 to 61999 | low |
| `CD-PORT-003` | error/warning | static | duplicate ports: error within simultaneous `startup`, warning across startup and commands | medium |
| `CD-NAME-001` | warning | static | duplicate startup or command names | low |
| `CD-REPO-001` | error | repo | simple referenced local file missing, such as `./scripts/setup.sh`, `bash script.sh`, or a compose file | low-medium |
| `CD-REPO-002` | warning | repo | package-manager mismatch, such as `npm ci` with only `pnpm-lock.yaml` | medium |
| `CD-REPO-003` | warning | repo | simple package script missing, such as `pnpm test` when the relevant package has no `test` script | medium |
| `CD-REPO-004` | warning | repo/heuristic | JavaScript repo has a lockfile or manifest but no obvious dependency-install step in `initialize` | medium-high |
| `CD-SECRET-001` | error | repo | secret-looking literal committed in setup: tokens, private keys, or password-bearing URLs | medium |
| `CD-PORT-004` | error | repo/heuristic | declared `port` contradicts an explicit command port such as `--port`, `-p`, or `PORT=` | low |
| `CD-START-001` | warning | heuristic | install, build, or migration-looking work in `startup` | medium |
| `CD-START-002` | warning | heuristic | `nohup`, trailing `&`, or manual sleep and poll readiness in `startup` | low-medium |
| `CD-START-003` | warning | heuristic | web or dev-server-looking startup lacks `port` | medium |
| `CD-LIFE-001` | warning | heuristic | long-running dev server appears in `initialize` or `refresh` | medium |
| `CD-LIFE-002` | info | heuristic | expensive bootstrap duplicated in `refresh` | high |
| `CD-CMD-001` | info | repo | test, lint, or typecheck exists in repo metadata but has no matching named Capy command | medium |

The scaffold implements only a subset of this catalog. Its `CD-SCHEMA-003` reports a JSON root that is not an object, which is the root-not-object case of the broader wrong-type rule; the remaining type checks, entry shape checks, and the timeout, port, name, repo, security, and heuristic rules are roadmap.

### Tuning decisions

- Missing timeouts should not warn. Capy has documented defaults.
- `initialize` and `refresh` both running dependency installation is not automatically bad. Capy's own docs example does that. The rule is only `info` when heavy bootstrap work appears duplicated.
- Unknown keys are warnings, not errors, because the official schema is unavailable.
- The validator must not invent undocumented icon enums or strict name formats.
- Complex shell behavior is out of scope. The tool should analyze simple direct patterns and stay silent when it cannot understand a command, rather than guessing.

## 6. Deliberate v1 exclusions

No:

- hosted dashboard;
- accounts;
- telemetry;
- runtime network access;
- Capy API integration;
- GitHub API integration;
- validation by executing setup commands;
- automatic repair;
- LLM or AI analysis;
- SARIF upload;
- sticky PR comments;
- generic agent readiness score;
- `.capy/rules` validation;
- machine-size validation;
- snapshot-state validation;
- validation that referenced secret names exist in Capy;
- cross-repository dependency ordering;
- support for Copilot, Cursor, or devcontainer setup formats;
- importer that converts other setup formats to Capy.

Machine size is explicitly out because Capy says machine size stays in the app and the committed file never carries it.

## 7. Technical design

### Runtime

- Rust, edition 2024, compiled to a single native binary
- CLI and later GitHub Action from the same repository
- action packaging and distribution channels are undecided; that work belongs to the release slice

### Implementation shape

Core pipeline:

```text
read setup file
→ parse JSON with source positions
→ build documented-shape model
→ build bounded repository index
→ run rule engine
→ emit text, JSON, or GitHub output
→ choose exit code
```

Internal finding shape, as emitted in JSON output:

```json
{
  "ruleId": "CD-SCHEMA-001",
  "severity": "warning",
  "message": "format_version is missing",
  "file": ".capy/setup.json",
  "line": 1,
  "column": 1
}
```

### Scaffold shape notes

Where the scaffold is narrower than this brief, it says so in [README.md](README.md):

- `line` and `column` are optional in the finding shape and are omitted when no location is known;
- `--strict` affects unknown top-level keys only, not nested or misplaced keys;
- `CD-SCHEMA-003` is limited to a non-object JSON root until the type checks land;
- the remaining v1 slices stay roadmap.

### Dependencies

Keep dependencies minimal.

The scaffold uses `clap` with derive for argument parsing and `serde`/`serde_json` for parsing and output. Tests are Rust integration tests using the standard library for temporary directories.

Do not adopt a JSON Schema validator as the main source of truth until an official schema exists. The v1 rules need custom severities and tolerant docs-derived validation, so a small hand-written schema layer is clearer.

### Schema source

Because the documented schema URL returned 404:

- vendor a docs-derived partial schema and rule contract;
- label it clearly as docs-derived;
- record the docs URLs and retrieval date in the repository;
- do not fetch the schema at runtime;
- if the official schema becomes reachable later, pin and vendor it, then test diffs deliberately.

This is not a blocker. It is a design constraint.

### Repository index

The validator reads only a bounded set of files:

- `.capy/setup.json`
- `package.json`
- workspace package manifests where cheaply discoverable
- npm, pnpm, yarn, and Bun lockfiles
- directly referenced setup scripts
- `docker-compose.yml` or compose files when directly referenced
- `.nvmrc` or `.node-version` where relevant
- Python, Go, or Rust manifests only where a rule needs them

It must not crawl the entire repository.

### Privacy boundary

- no network requests during validation;
- no telemetry;
- no Capy token;
- no GitHub token;
- no uploading repository contents;
- no executing repository commands;
- no reading outside the target repository root;
- no following symlinks outside the root.

Acquiring or building the tool may use the network; validation itself does not.

### Multi-repository behavior

Capy setup is per repository. Therefore:

- one invocation validates one repository root;
- a multi-repository project uses one action step per repository or a matrix;
- v1 does not infer cross-repository ordering or dependencies.

This matches the documented model. Do not invent a project-level config.

### Monorepo behavior

- `.capy/setup.json` is expected at the git root;
- commands run from the repository root;
- simple `cd packages/web && ...` patterns can be understood;
- workspace metadata can be read where cheap;
- arbitrary shell logic is not interpreted;
- if setup delegates to `bash .capy/initialize.sh`, v1 may inspect that direct file for obvious install or start patterns, but must not claim full shell analysis.

### Missing-file behavior

- missing `.capy/setup.json`: pass with a note by default;
- with `--require-setup`: validation failure;
- missing directly referenced script or file: error when the reference is simple and high-confidence;
- missing optional repo metadata: no finding.

## 8. Competitive and adjacent scan

### Covered already

| Area | Existing coverage |
|---|---|
| devcontainer | official schema, several validators, deep static checks, validation by execution through `devcontainers/ci` |
| Copilot setup | setup file itself runs as a GitHub Actions workflow, and some static validators exist |
| Cursor environment | official schema, agnix and agent-lint structural validation, in-product agent verification |
| `AGENTS.md` | crowded: `agentsmd-check`, agnix, agent-lint, and others |
| Agent skills | crowded: multiple `SKILL.md` validators and evaluators |
| Generic agent readiness | crowded and noisy: agentlint, setup-doctor, repo-ready, agentable, and others |
| MCP and security | crowded security and permission scanning space |

### Capy-specific coverage found

| Tool or system | What it does | What it does not do |
|---|---|---|
| Capy `capy-setup` skill | generates, repairs, or audits setup by testing commands on a machine | static local validation, PR validation, CI gate |
| Capy snapshot test build | runtime validation through Capy infrastructure | free, local, static pre-merge validation |
| Orca importer | reads `.capy/setup.json` and imports only `scripts.initialize` | schema validation, semantic validation, CI, feedback to repo |
| Capy public API | projects, threads, usage, and other current public resources | no setup or snapshot API |

### Remaining gap

The precise gap is static, local, Capy-specific schema and semantic validation at PR time.

It is not generic agent linting, generic readiness scoring, validation by execution, or replacing Capy's own setup generation.

Do not overclaim that nobody could build this. agnix or agent-lint could add Capy support. The opportunity is to be early and deeper, not to own a broad platform moat.

## 9. Naming and positioning

The public name is `capy-doctor`.

This name is clear. The risk is that Capy's terms restrict use of its name, and unrelated projects already use `capy doctor` or doctor-style subcommands. The maintainer has chosen the clearer name anyway. Distribution and package registries are not chosen yet.

Positioning must stay explicit:

> capy-doctor is an independent open-source validator for `.capy/setup.json` and Capy environment setup files.

Use:

- "compatible with Capy"
- "for Capy setup files"
- "independent open-source project"

Do not use:

- the Capy logo;
- branding that copies Capy;
- "official";
- wording that implies Capy endorses or maintains the project.

## 10. One-week validation plan

### Corpus

Build a fixture corpus from:

1. the exact Capy docs example;
2. the public real-world examples found during research;
3. deliberately broken variants;
4. dogfood repositories covering pnpm, Bun, Python or uv, and Go.

### Fixture cases

At minimum:

- valid docs example;
- malformed JSON;
- unsupported `format_version`;
- timeout below or above documented bounds;
- reserved Capy port;
- declared port contradicting `--port`;
- `pnpm dev` startup without `port`;
- install in `startup`;
- `nohup` or trailing `&`;
- missing referenced script;
- npm and pnpm lockfile mismatch;
- missing package script;
- secret-looking token;
- valid monorepo command with `cd packages/x`;
- missing `.capy/setup.json`;
- app-only repo with `--require-setup`.

### Week plan

| Day | Validation work |
|---|---|
| 1 | freeze rule catalog, fixture format, output shape, package skeleton |
| 2 | implement parser and core schema checks, docs example must pass |
| 3 | implement repo cross-checks and fixtures |
| 4 | implement lifecycle and port heuristics, tune false positives |
| 5 | dogfood against real candidate setup files and the public corpus |
| 6 | action packaging, annotations, step summary, CI run |
| 7 | review evidence and decide continue, kill, or expand |

### Success signals

The week is successful if:

- it catches at least one real mistake or high-risk mismatch in a real config, not only synthetic fixtures;
- the exact Capy docs example passes without false-positive errors;
- corrected dogfood repositories produce zero error-level noise;
- local runtime is under 2 seconds on the dogfood repositories;
- action runtime is under 30 seconds excluding checkout;
- warnings are understandable without explanation;
- at least one real config becomes better because of the findings.

Optional after explicit approval: ask a small number of Capy users whether they commit setup files and whether they would install the action.

### Failure and kill signals

Kill or pause if:

- Capy ships or announces the same static validator;
- the format proves too unstable or private to validate honestly;
- committed-file usage is too rare even among interested Capy users;
- checks catch only trivia rather than machine-time mistakes;
- false-positive warnings remain high after tuning;
- correct validation requires executing scripts in most real repositories, making static analysis insufficient;
- the validator cannot produce low-noise output on the real public corpus.

## 11. Build plan

### Slice 1: core engine

- CLI skeleton
- target discovery
- JSON parsing with positions
- finding model
- text output
- exit codes

Proof: malformed JSON fixture exits 1 and points to the right line.

### Slice 2: documented structural validation

- `format_version`
- documented types
- timeouts
- ports
- duplicate names
- unknown or misplaced keys

Proof: docs example passes, broken schema fixtures fail with golden output.

### Slice 3: repository scanner

- package-manager detection
- package script detection
- direct script and file existence
- secret-looking literals

Proof: fixture repositories for npm, pnpm, and Bun mismatches pass or fail as expected.

### Slice 4: lifecycle and port heuristics

- startup install, build, or migration
- dev server missing port
- backgrounding or polling
- declared port mismatch
- long-running process in setup phases

Proof: heuristic fixtures produce intended warning or info, valid fixtures stay quiet.

### Slice 5: output and annotations

- JSON output
- GitHub format
- line and column annotations
- step summary

Proof: action output appears as file annotations in a test pull request.

### Slice 6: GitHub Action and release

- `action.yml`
- packaging the binary for the action environment
- versioning and release workflow

Proof: a separate test repository consumes `uses: ...@v1`.

### Slice 7: dogfood and tuning

- real repositories
- real public corpus
- false-positive review
- README examples

Proof: measured runtime, findings list, corrected configs.

### Parallelizable work

After slice 1 defines the finding and repo-index interfaces, these can proceed in parallel:

- schema rules;
- repository scanner rules;
- lifecycle heuristics;
- fixture corpus.

Action packaging depends on output formats. Public copy waits until implementation starts.

## 12. Capy Ambassador angle

This can become a strong Capy Ambassador contribution only after it is real.

Correct framing:

- an open-source utility built from real Capy use;
- a written guide showing how committed setup can be validated before merge;
- real dogfooding evidence;
- honest limitations and the static-versus-runtime boundary.

Not correct:

- claiming it exists before the public implementation exists;
- claiming adoption or usefulness without evidence;
- implying Capy endorsement;
- making the ambassador link the point of the post.

Any public post should carry plain disclosure, for example:

> Disclosure: I'm a Capy Ambassador and get Capy Max free.

Best eventual contribution shape:

> "I put my Capy setup in `.capy/setup.json`. Then I built a small open-source CI validator so bad setup changes fail in the PR before they activate."

That is reusable, technical, and evidence-based.

## 13. Open questions

No product-direction questions remain before implementation.

Settled since the research: the implementation is Rust (edition 2024), replacing the original TypeScript and Node.js proposal. Distribution channels remain undecided.

The remaining questions are implementation questions that evidence should settle:

- how noisy the heuristic rules are on real repositories;
- whether the official schema becomes publicly available;
- whether direct shell-script inspection is enough or too fragile;
- whether committed-file adoption is large enough to justify continued work.
