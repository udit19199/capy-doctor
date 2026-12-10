import { appendFileSync } from "node:fs";
import { run, tally } from "./run.ts";

const input = (name: string) => process.env[`INPUT_${name.toUpperCase()}`] ?? "";
const args = [input("path") || ".", "--format", "github", "--fail-on", input("fail-on") || "error"];
if (input("require-setup") === "true") args.push("--require-setup");

try {
  const { code, output, report } = run(args);
  console.log(output);
  if (report) {
    const c = tally(report.findings);
    const outputs = { "setup-found": report.setupFound, "error-count": c.error, "warning-count": c.warning, "info-count": c.info };
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(outputs).map(([k, v]) => `${k}=${v}\n`).join(""));
    const rows = report.findings.map((f) => `| ${f.severity} | \`${f.ruleId}\` | ${f.file}${f.line ? `:${f.line}` : ""} | ${f.message.replace(/\|/g, "\\|")} |`);
    const summary = ["## capy-doctor", "", `${c.error} errors, ${c.warning} warnings, ${c.info} info`, "", ...(rows.length ? ["| Severity | Rule | Where | Finding |", "|---|---|---|---|", ...rows] : [])].join("\n");
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
  process.exitCode = code;
} catch (error) {
  console.log(`::error::capy-doctor: ${(error as Error).message.replace(/\r?\n/g, " ")}`);
  process.exitCode = 2;
}
