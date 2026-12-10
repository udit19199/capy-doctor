import { parseArgs } from "node:util";
import { check, type Finding, type Report, type Severity } from "./check.ts";

const RANK: Record<Severity, number> = { info: 0, warning: 1, error: 2 };
const FORMATS = ["text", "json", "github"];
const USAGE = "Usage: capy-doctor [path] [--format text|json|github] [--fail-on error|warning|info] [--require-setup]";

export type Run = { code: number; output: string; report?: Report };

export function tally(findings: Finding[]): Record<Severity, number> {
  const result = { error: 0, warning: 0, info: 0 };
  for (const f of findings) result[f.severity]++;
  return result;
}

function escape(value: string, property = false): string {
  const s = value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  return property ? s.replace(/:/g, "%3A").replace(/,/g, "%2C") : s;
}

function render(report: Report, format: string): string {
  const { findings } = report;
  if (format === "json") return JSON.stringify(report, null, 2);
  const lines = findings.map((f) => {
    const where = f.line ? `${f.file}:${f.line}:${f.column}` : f.file;
    if (format === "github") {
      const level = f.severity === "info" ? "notice" : f.severity;
      const pos = f.line ? `,line=${f.line},col=${f.column}` : "";
      return `::${level} file=${escape(f.file, true)}${pos},title=${f.ruleId}::${escape(`${f.message} ${f.docs}`)}`;
    }
    return `${where} ${f.severity} ${f.ruleId} ${f.message}\n  ${f.docs}`;
  });
  const c = tally(findings);
  return [...lines, `${c.error} errors, ${c.warning} warnings, ${c.info} info`].join("\n");
}

export function run(argv: string[]): Run {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        format: { type: "string", default: "text" },
        "fail-on": { type: "string", default: "error" },
        "require-setup": { type: "boolean", default: false },
        help: { type: "boolean", default: false },
      },
    });
  } catch (error) {
    return { code: 2, output: `${(error as Error).message}\n${USAGE}` };
  }
  const { values, positionals } = parsed;
  if (values.help) return { code: 0, output: USAGE };
  const failOn = values["fail-on"] as Severity;
  if (!FORMATS.includes(values.format) || !Object.hasOwn(RANK, failOn) || positionals.length > 1) return { code: 2, output: USAGE };
  const report = check(positionals[0] ?? ".", values["require-setup"]);
  const failed = report.findings.some((f) => RANK[f.severity] >= RANK[failOn]);
  return { code: failed ? 1 : 0, output: render(report, values.format), report };
}
