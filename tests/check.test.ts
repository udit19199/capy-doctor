import assert from "node:assert/strict";
import { test } from "node:test";
import { check, DOCS, validate } from "../src/check.ts";

const fixture = (name: string) => new URL(`fixtures/${name}`, import.meta.url).pathname;
const ids = (name: string) => check(fixture(name)).findings.map((f) => f.ruleId);
const base = { format_version: 1, scripts: { initialize: "", refresh: "" }, startup: [], commands: [] };
const rules = (setup: object, root = fixture("no-setup")) => validate(JSON.stringify(setup, null, 2), root).map((f) => f.ruleId);

test("the Capy docs example passes", () => {
  assert.deepEqual(ids("docs-example"), []);
});

test("going-merry's setup passes", () => {
  assert.deepEqual(ids("going-merry"), []);
});

test("going-merry before #15 misses the required startup and commands keys", () => {
  const findings = check(fixture("going-merry-before-15")).findings;
  assert.deepEqual(findings.map((f) => f.ruleId), ["CD-SCHEMA-005", "CD-SCHEMA-005"]);
  assert.match(findings[0].message, /"startup"/);
  assert.match(findings[1].message, /"commands"/);
});

test("a broken setup reports every rule at its position", () => {
  const findings = check(fixture("broken")).findings;
  assert.deepEqual(findings.map((f) => `${f.line} ${f.ruleId}`), [
    "3 CD-SCHEMA-004",
    "5 CD-REPO-002",
    "5 CD-REPO-001",
    "6 CD-REPO-002",
    "8 CD-TIME-001",
    "8 CD-TIME-001",
    "10 CD-PORT-004",
    "10 CD-START-002",
    "11 CD-START-001",
    "11 CD-START-003",
    "12 CD-NAME-001",
    "12 CD-PORT-002",
    "12 CD-TIME-002",
    "13 CD-PORT-003",
    "15 CD-CMD-001",
    "16 CD-REPO-003",
    "17 CD-SECRET-001",
    "18 CD-PORT-003",
    "18 CD-REPO-003",
    "19 CD-SCHEMA-003",
  ]);
  assert.equal(findings.find((f) => f.line === 13)?.severity, "error");
  assert.equal(findings.find((f) => f.line === 18 && f.ruleId === "CD-PORT-003")?.severity, "warning");
});

test("delegated scripts are checked for existence and not guessed into", () => {
  assert.deepEqual(ids("delegated"), ["CD-REPO-001"]);
});

test("a missing setup is a note unless required", () => {
  assert.deepEqual(check(fixture("no-setup")).findings.map((f) => f.severity), ["info"]);
  assert.deepEqual(check(fixture("no-setup"), true).findings.map((f) => f.severity), ["error"]);
  assert.equal(check(fixture("no-setup")).setupFound, false);
});

test("a direct file path is accepted", () => {
  assert.deepEqual(check(`${fixture("going-merry")}/.capy/setup.json`).findings, []);
});

test("invalid JSON, comments and trailing commas are syntax errors", () => {
  for (const text of ["{", '{ "format_version": 1, }', '// x\n{}']) assert.deepEqual(validate(text, fixture("no-setup")).map((f) => f.ruleId), ["CD-JSON-001"]);
  assert.deepEqual(validate("[]", fixture("no-setup")).map((f) => f.ruleId), ["CD-SCHEMA-003"]);
});

test("format_version", () => {
  const { format_version, ...rest } = base;
  assert.deepEqual(rules(rest), ["CD-SCHEMA-001"]);
  assert.deepEqual(rules({ ...base, format_version: 2 }), ["CD-SCHEMA-002"]);
});

test("required keys and types", () => {
  assert.deepEqual(rules({ ...base, scripts: { initialize: "" } }), ["CD-SCHEMA-005"]);
  assert.deepEqual(rules({ ...base, scripts: "pnpm i" }), ["CD-SCHEMA-003"]);
  assert.deepEqual(rules({ ...base, startup: {} }), ["CD-SCHEMA-003"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "x", command: "" }] }), ["CD-SCHEMA-003"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "x", command: "y", icon: 1 }] }), ["CD-SCHEMA-003"]);
});

test("unknown and misplaced keys", () => {
  assert.deepEqual(rules({ ...base, repository: "a/b", branch: "main", hooks: {} }), ["CD-SCHEMA-004", "CD-SCHEMA-004", "CD-SCHEMA-004"]);
  assert.deepEqual(rules({ ...base, scripts: { ...base.scripts, setup: "" } }), ["CD-SCHEMA-004"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "x", command: "y", cwd: "z" }] }), ["CD-SCHEMA-004"]);
});

test("timeouts and ports at their documented bounds", () => {
  assert.deepEqual(rules({ ...base, timeouts: { initialize: 60, refresh: 3600 } }), []);
  assert.deepEqual(rules({ ...base, timeouts: { refresh: 59.5 } }), ["CD-TIME-001"]);
  assert.deepEqual(rules({ ...base, startup: [{ name: "a", command: "b", timeout: 3601 }] }), ["CD-TIME-002"]);
  assert.deepEqual(rules({ ...base, startup: [{ name: "a", command: "b", port: 65536 }] }), ["CD-PORT-001"]);
  for (const port of [8484, 8485, 49983, 61000, 61999]) assert.deepEqual(rules({ ...base, commands: [{ name: "a", command: "b", port }] }), ["CD-PORT-002"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "a", command: "b", port: 62000 }] }), []);
  assert.deepEqual(rules({ ...base, startup: [{ name: "web", command: "PORT=4000 pnpm start", port: 3000 }] }), ["CD-PORT-004"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "check", command: "cargo check -p api", port: 3000 }] }), []);
});

test("startup heuristics", () => {
  const startup = (command: string, port?: number) => rules({ ...base, startup: [{ name: "s", command, ...(port ? { port } : {}) }] });
  assert.deepEqual(startup("docker compose up -d --wait postgres"), []);
  assert.deepEqual(startup("pnpm dev", 3000), []);
  assert.deepEqual(startup("pnpm start 2>&1 | tee log", 3000), []);
  assert.deepEqual(startup("pnpm dev"), ["CD-START-003"]);
  assert.deepEqual(startup("python -m http.server &", 8000), ["CD-START-002"]);
  assert.deepEqual(startup("until curl -s localhost:3000; do sleep 1; done"), ["CD-START-002"]);
  assert.deepEqual(startup("pnpm prisma migrate deploy"), ["CD-START-001"]);
});

test("lifecycle heuristics", () => {
  assert.deepEqual(rules({ ...base, scripts: { initialize: "pnpm dev", refresh: "" } }), ["CD-LIFE-001"]);
  assert.deepEqual(rules({ ...base, scripts: { initialize: "pnpm vite build", refresh: "" } }), []);
  assert.deepEqual(rules({ ...base, scripts: { initialize: "npx playwright install", refresh: "npx playwright install" } }), ["CD-LIFE-002"]);
  assert.deepEqual(rules({ ...base, scripts: { initialize: "npx playwright install", refresh: "[ -f .stamp ] || npx playwright install" } }), []);
});

test("repository cross-checks", () => {
  const root = fixture("docs-example");
  const test = { name: "test", command: "pnpm test" };
  const repo = (initialize: string, ...commands: object[]) => rules({ ...base, scripts: { initialize, refresh: "" }, commands: [test, ...commands] }, root);
  assert.deepEqual(repo("pnpm i"), []);
  assert.deepEqual(repo("bun install"), ["CD-REPO-002"]);
  assert.deepEqual(repo("npm install -g pnpm && pnpm i"), []);
  assert.deepEqual(repo("echo hi"), ["CD-REPO-004"]);
  assert.deepEqual(repo("pnpm i", { name: "a", command: "pnpm run lint" }, { name: "b", command: "pnpm exec tsc" }, { name: "c", command: "pnpm typecheck" }, { name: "d", command: "pnpm -F web lint" }), ["CD-REPO-003", "CD-REPO-003"]);
  assert.deepEqual(rules({ ...base, scripts: { initialize: "pnpm i", refresh: "" } }, root), ["CD-CMD-001"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "a", command: "bash /workspace/other/setup.sh && sh $HOME/x.sh && cd web && bash missing.sh" }] }), []);
  assert.deepEqual(rules({ ...base, startup: [{ name: "db", command: "docker compose -f infra/compose.yml up -d --wait" }] }), ["CD-REPO-001"]);
  assert.deepEqual(repo("pnpm i", { name: "a", command: "node lib/index.js && pnpm toString" }), ["CD-REPO-001", "CD-REPO-003"]);
});

test("secret-looking literals are errors and variables are not", () => {
  const command = (c: string) => rules({ ...base, commands: [{ name: "a", command: c }] });
  assert.deepEqual(command("echo ghp_" + "a".repeat(36)), ["CD-SECRET-001"]);
  assert.deepEqual(command("curl https://user:pa55@host"), ["CD-SECRET-001"]);
  assert.deepEqual(command("echo sk-ant-api03-" + "Ab1".repeat(12)), ["CD-SECRET-001"]);
  assert.deepEqual(command("curl https://user:$PASSWORD@host && echo $GITHUB_TOKEN"), []);
});

test("review regressions stay fixed", () => {
  assert.throws(() => check(fixture("does-not-exist")), /does not exist/);
  assert.deepEqual(rules({ ...base, commands: [{ name: "a", command: "pnpm test" }] }, fixture("odd-package")), ["CD-REPO-004", "CD-REPO-003"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "a", command: "node dist/server.js && source .venv/bin/activate && bash package.json/a.sh" }] }), ["CD-REPO-001"]);
  assert.deepEqual(rules({ ...base, commands: [{ name: "a", command: "pnpm dlx sk-layout-component-widget-demo-thing" }] }), []);
  assert.deepEqual(rules({ ...base, scripts: { initialize: "npm i -g vite && pip install uvicorn", refresh: "" } }), []);
  assert.deepEqual(rules({ ...base, startup: [{ name: "db", command: "docker run -p 5432:5432 postgres", port: 5432 }] }), []);
});

test("every rule cites a Capy doc", () => {
  for (const url of Object.values(DOCS)) assert.match(url, /^https:\/\/docs\.capy\.ai\//);
});
