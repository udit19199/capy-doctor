import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../src/run.ts";

const fixture = (name: string) => new URL(`fixtures/${name}`, import.meta.url).pathname;

test("exit codes", () => {
  assert.equal(run([fixture("docs-example")]).code, 0);
  assert.equal(run([fixture("broken")]).code, 1);
  assert.equal(run([fixture("no-setup")]).code, 0);
  assert.equal(run([fixture("no-setup"), "--require-setup"]).code, 1);
  assert.equal(run(["--format", "xml"]).code, 2);
  assert.equal(run(["--nope"]).code, 2);
  assert.equal(run([fixture("broken"), "--fail-on", "constructor"]).code, 2);
});

test("--fail-on lowers the failing severity", () => {
  assert.equal(run([fixture("no-setup"), "--fail-on", "info"]).code, 1);
  assert.equal(run([fixture("delegated"), "--fail-on", "warning"]).code, 1);
});

test("text output names position, rule and doc", () => {
  const { output } = run([fixture("going-merry-before-15")]);
  assert.match(output, /^\.capy\/setup\.json:1:1 error CD-SCHEMA-005 Missing required key "startup"/);
  assert.match(output, /https:\/\/docs\.capy\.ai\/skills/);
  assert.match(output, /2 errors, 0 warnings, 0 info$/);
});

test("json output is the report", () => {
  const report = JSON.parse(run([fixture("delegated"), "--format", "json"]).output);
  assert.equal(report.setupFound, true);
  assert.deepEqual(report.findings.map((f: { ruleId: string }) => f.ruleId), ["CD-REPO-001"]);
});

test("github output is workflow annotations", () => {
  const { output } = run([fixture("delegated"), "--format", "github"]);
  assert.match(output, /^::error file=\.capy\/setup\.json,line=6,col=16,title=CD-REPO-001::References \.capy\/refresh\.sh/);
});

test("the action writes outputs and a step summary", () => {
  const dir = mkdtempSync(join(tmpdir(), "capy-doctor-"));
  const env = { ...process.env, INPUT_PATH: fixture("broken"), "INPUT_FAIL-ON": "error", GITHUB_OUTPUT: join(dir, "out"), GITHUB_STEP_SUMMARY: join(dir, "summary") };
  const result = spawnSync(process.execPath, [new URL("../src/action.ts", import.meta.url).pathname], { env, encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /::warning file=\.capy\/setup\.json,line=5/);
  assert.equal(readFileSync(join(dir, "out"), "utf8"), "setup-found=true\nerror-count=10\nwarning-count=9\ninfo-count=1\n");
  assert.match(readFileSync(join(dir, "summary"), "utf8"), /\| error \| `CD-SCHEMA-004` \| \.capy\/setup\.json:3 \|/);
});
