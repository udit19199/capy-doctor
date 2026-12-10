import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { findNodeAtLocation, getNodeValue, parseTree, type Node, type ParseError } from "jsonc-parser";

export type Severity = "error" | "warning" | "info";

export type Finding = {
  ruleId: string;
  severity: Severity;
  message: string;
  docs: string;
  file: string;
  line?: number;
  column?: number;
};

export type Report = { setupFound: boolean; findings: Finding[] };

const ENV = "https://docs.capy.ai/environment";
const SKILL = "https://docs.capy.ai/skills";

export const DOCS: Record<string, string> = {
  "CD-SETUP-001": ENV + "#keeping-setup-in-the-repository",
  "CD-JSON-001": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-001": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-002": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-003": ENV + "#keeping-setup-in-the-repository",
  "CD-SCHEMA-004": SKILL,
  "CD-SCHEMA-005": SKILL,
  "CD-TIME-001": ENV + "#the-two-setup-phases",
  "CD-TIME-002": ENV + "#the-two-setup-phases",
  "CD-PORT-001": ENV + "#startup",
  "CD-PORT-002": "https://docs.capy.ai/machines#previews",
  "CD-PORT-003": ENV + "#startup",
  "CD-PORT-004": ENV + "#startup",
  "CD-NAME-001": ENV + "#commands",
  "CD-REPO-001": ENV + "#how-scripts-execute",
  "CD-REPO-002": ENV + "#initialize",
  "CD-REPO-003": ENV + "#commands",
  "CD-REPO-004": ENV + "#initialize",
  "CD-SECRET-001": "https://docs.capy.ai/secrets",
  "CD-START-001": ENV + "#startup",
  "CD-START-002": ENV + "#startup",
  "CD-START-003": ENV + "#startup",
  "CD-LIFE-001": SKILL,
  "CD-LIFE-002": ENV + "#refresh",
  "CD-CMD-001": ENV + "#commands",
};

const SETUP = ".capy/setup.json";
const TOP = ["$schema", "format_version", "scripts", "timeouts", "startup", "commands"];
const PHASES = ["initialize", "refresh"];
const ENTRY = ["name", "command", "icon", "port", "timeout"];
const MISPLACED: Record<string, string> = {
  vm_size: "machine size stays in the app; the file never carries it",
  hooks: "tool hooks stay in the app; the file never carries them",
  repository: "the file is the repository's entry without the repository name",
  branch: "the file is the repository's entry without the branch",
  repositories: "the file is one repository's entry, not the project document",
};
const LOCKS: Record<string, string[]> = {
  npm: ["package-lock.json", "npm-shrinkwrap.json"],
  pnpm: ["pnpm-lock.yaml"],
  yarn: ["yarn.lock"],
  bun: ["bun.lock", "bun.lockb"],
};
const BUILTINS = new Set(["add", "audit", "bin", "config", "create", "dedupe", "deploy", "dlx", "doctor", "env", "exec", "fetch", "i", "import", "info", "init", "install", "licenses", "link", "list", "ls", "outdated", "pack", "patch", "plugin", "prune", "publish", "rebuild", "remove", "rm", "root", "set", "setup", "store", "unlink", "up", "update", "upgrade", "version", "why", "workspace", "workspaces"]);
const SCOPED = new Set(["-F", "--filter", "-r", "--recursive", "-w", "--workspace", "--workspaces", "-ws", "--prefix", "--dir", "-C", "--cwd", "-g", "--global"]);
const SECRETS = [
  /gh[pousr]_[A-Za-z0-9]{36,}/g,
  /github_pat_[A-Za-z0-9_]{22,}/g,
  /glpat-[A-Za-z0-9_-]{20,}/g,
  /npm_[A-Za-z0-9]{36}/g,
  /\bsk-(?:proj-|ant-)?(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{32,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /AIza[0-9A-Za-z_-]{35}/g,
  /xox[abposr]-[A-Za-z0-9-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  /[a-z][a-z0-9+.-]*:\/\/[^\s:@\/"'$]+:[^\s@\/"'$]+@/gi,
];
const INSTALL = /\b(?:npm|pnpm|yarn|bun)\s+(?:install|ci|i|add)\b|\bpip3?\s+install\b|\buv\s+(?:sync|pip\s+install)\b|\bpoetry\s+install\b|\bbundle\s+install\b|\bapt(?:-get)?\s+install\b/;
const BUILD = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build\b|\b(?:cargo|go|swift)\s+build\b|\bdocker\s+build\b|\bmigrat(?:e|ion)\b|\bprisma\s+db\s+push\b/;
const DEV = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve|preview)\b|\bnext\s+(?:dev|start)\b|\bvite\b(?!\s+build)|\buvicorn\b|\bgunicorn\b|\bflask\s+run\b|\bmanage\.py\s+runserver\b|\brails\s+s(?:erver)?\b|\bhttp\.server\b/;
const HEAVY = /\bplaywright\s+install\b|\bapt(?:-get)?\s+install\b|\b(?:cargo|go|swift)\s+build\b|\bdocker\s+build\b|\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build\b/;
const JS_INSTALL = /\b(?:npm|pnpm|bun)\s+(?:install|ci|i)\b|\byarn(?:\s+install)?\s*(?:$|&&|;|\n|--)/m;
const PORT_FLAG = /(?:--port[=\s]+|(?:^|\s)-p\s+|\bPORT=)(\d+)\b/;

type Entry = { list: "startup" | "commands"; name: string; command: string; port?: number; declaresPort: boolean; node: Node };
type Invocation = { pm: string; script: string };

export function check(target: string, requireSetup = false): Report {
  const stat = statSync(target, { throwIfNoEntry: false });
  if (!stat) throw new Error(`${target} does not exist`);
  const setupPath = stat?.isFile() ? resolve(target) : join(resolve(target), SETUP);
  const root = stat?.isFile() ? (dirname(setupPath).endsWith(sep + ".capy") ? dirname(dirname(setupPath)) : dirname(setupPath)) : resolve(target);
  const file = relative(root, setupPath);
  if (!lstatSync(setupPath, { throwIfNoEntry: false })) {
    const finding: Finding = requireSetup
      ? { ruleId: "CD-SETUP-001", severity: "error", message: "No " + SETUP + " found and --require-setup is set.", docs: DOCS["CD-SETUP-001"], file }
      : { ruleId: "CD-SETUP-001", severity: "info", message: "No " + SETUP + " found; nothing to check.", docs: DOCS["CD-SETUP-001"], file };
    return { setupFound: false, findings: [finding] };
  }
  const text = readFileSync(setupPath, "utf8");
  return { setupFound: true, findings: validate(text, root, file) };
}

export function validate(text: string, root: string, file = SETUP): Finding[] {
  const findings: Finding[] = [];
  const lineStarts = [0, ...[...text.matchAll(/\n/g)].map((m) => m.index + 1)];
  const at = (offset: number) => {
    const line = lineStarts.findLastIndex((s) => s <= offset);
    return { line: line + 1, column: offset - lineStarts[line] + 1 };
  };
  const add = (ruleId: string, severity: Severity, message: string, offset?: number) =>
    findings.push({ ruleId, severity, message, docs: DOCS[ruleId], file, ...(offset === undefined ? {} : at(offset)) });

  const errors: ParseError[] = [];
  const tree = parseTree(text, errors, { disallowComments: true, allowTrailingComma: false });
  if (errors.length || !tree) {
    add("CD-JSON-001", "error", "Not valid JSON.", errors[0]?.offset ?? 0);
    return findings;
  }
  if (tree.type !== "object") {
    add("CD-SCHEMA-003", "error", "The setup file must be a JSON object.", tree.offset);
    return findings;
  }

  const unknownKeys = (node: Node, allowed: string[], where: string) => {
    for (const prop of node.children ?? []) {
      const key = String(prop.children?.[0].value);
      if (allowed.includes(key)) continue;
      const why = where === "" ? MISPLACED[key] : undefined;
      add("CD-SCHEMA-004", "error", "Unknown key \"" + where + key + "\"" + (why ? ": " + why + "." : "; Capy rejects unknown keys."), prop.offset);
    }
  };
  const required = (node: Node, key: string, where: string) => {
    const found = findNodeAtLocation(node, [key]);
    if (!found) add("CD-SCHEMA-005", "error", "Missing required key \"" + where + key + "\"" + (where === "scripts." ? "; use \"\" when the phase has no work." : "; use [] when there are none."), node.offset);
    return found;
  };
  const typed = (node: Node, type: string, label: string) => {
    if (node.type === type) return true;
    add("CD-SCHEMA-003", "error", "\"" + label + "\" must be " + (type === "array" ? "an array" : "a" + (type === "object" ? "n " : " ") + type) + ".", node.offset);
    return false;
  };
  const integer = (node: Node, label: string, min: number, max: number, ruleId: string) => {
    const value = getNodeValue(node);
    if (!Number.isInteger(value)) return add(ruleId, "error", "\"" + label + "\" must be an integer from " + min + " to " + max + ".", node.offset);
    if (value < min || value > max) add(ruleId, "error", "\"" + label + "\" is " + value + "; Capy allows " + min + " to " + max + ".", node.offset);
  };

  unknownKeys(tree, TOP, "");
  const schema = findNodeAtLocation(tree, ["$schema"]);
  if (schema) typed(schema, "string", "$schema");
  const version = findNodeAtLocation(tree, ["format_version"]);
  if (!version) add("CD-SCHEMA-001", "warning", "Missing \"format_version\"; the documented value is 1.", tree.offset);
  else if (version.value !== 1) add("CD-SCHEMA-002", "error", "\"format_version\" is " + JSON.stringify(getNodeValue(version)) + "; the only documented value is 1.", version.offset);

  const scripts: Partial<Record<string, { text: string; node: Node }>> = {};
  const scriptsNode = required(tree, "scripts", "");
  if (scriptsNode && typed(scriptsNode, "object", "scripts")) {
    unknownKeys(scriptsNode, PHASES, "scripts.");
    for (const phase of PHASES) {
      const node = required(scriptsNode, phase, "scripts.");
      if (node && typed(node, "string", "scripts." + phase)) scripts[phase] = { text: node.value, node };
    }
  }

  const timeouts = findNodeAtLocation(tree, ["timeouts"]);
  if (timeouts && typed(timeouts, "object", "timeouts")) {
    unknownKeys(timeouts, PHASES, "timeouts.");
    for (const phase of PHASES) {
      const node = findNodeAtLocation(timeouts, [phase]);
      if (node) integer(node, "timeouts." + phase, 60, 3600, "CD-TIME-001");
    }
  }

  const entries: Entry[] = [];
  for (const list of ["startup", "commands"] as const) {
    const listNode = required(tree, list, "");
    if (!listNode || !typed(listNode, "array", list)) continue;
    for (const [i, node] of (listNode.children ?? []).entries()) {
      const label = list + "[" + i + "]";
      if (!typed(node, "object", label)) continue;
      unknownKeys(node, ENTRY, label + ".");
      const name = findNodeAtLocation(node, ["name"]);
      const command = findNodeAtLocation(node, ["command"]);
      const port = findNodeAtLocation(node, ["port"]);
      const timeout = findNodeAtLocation(node, ["timeout"]);
      const icon = findNodeAtLocation(node, ["icon"]);
      if (icon) typed(icon, "string", label + ".icon");
      if (timeout) integer(timeout, label + ".timeout", 1, 3600, "CD-TIME-002");
      let portValue: number | undefined;
      if (port) {
        const value = getNodeValue(port);
        if (!Number.isInteger(value) || value < 1 || value > 65535) add("CD-PORT-001", "error", "\"" + label + ".port\" must be an integer from 1 to 65535.", port.offset);
        else if ([8090, 8484, 8485, 49983].includes(value) || (value >= 61000 && value <= 61999)) add("CD-PORT-002", "error", "Port " + value + " in " + label + " is reserved for Capy (8090, 8484, 8485, 49983, 61000-61999).", port.offset);
        else portValue = value;
      }
      const valid = (n: Node | undefined, key: string) => {
        if (n?.type === "string" && n.value.trim() !== "") return true;
        add("CD-SCHEMA-003", "error", "\"" + label + "." + key + "\" must be a non-empty string.", (n ?? node).offset);
        return false;
      };
      if (valid(name, "name") && valid(command, "command") && command && name) entries.push({ list, name: name.value, command: command.value, port: portValue, declaresPort: port !== undefined, node: command });
    }
  }

  for (const list of ["startup", "commands"]) {
    const seen = new Set<string>();
    for (const e of entries.filter((e) => e.list === list)) {
      if (seen.has(e.name)) add("CD-NAME-001", "warning", "Duplicate " + list + " name \"" + e.name + "\".", e.node.offset);
      seen.add(e.name);
    }
  }
  const startupPorts = new Map<number, string>();
  for (const e of entries.filter((e) => e.list === "startup" && e.port !== undefined)) {
    const other = startupPorts.get(e.port!);
    if (other) add("CD-PORT-003", "error", "Startup entries \"" + other + "\" and \"" + e.name + "\" both declare port " + e.port + ".", e.node.offset);
    else startupPorts.set(e.port!, e.name);
  }
  for (const e of entries.filter((e) => e.list === "commands" && e.port !== undefined)) {
    const other = startupPorts.get(e.port!);
    if (other) add("CD-PORT-003", "warning", "Command \"" + e.name + "\" declares port " + e.port + ", already used by startup entry \"" + other + "\".", e.node.offset);
  }
  for (const e of entries) {
    const flag = e.command.match(PORT_FLAG);
    if (flag && !/\bdocker\b/.test(e.command) && e.port !== undefined && Number(flag[1]) !== e.port) add("CD-PORT-004", "error", "\"" + e.name + "\" declares port " + e.port + " but its command uses " + flag[1] + ".", e.node.offset);
  }
  for (const e of entries.filter((e) => e.list === "startup")) {
    if (INSTALL.test(e.command) || BUILD.test(e.command)) add("CD-START-001", "warning", "Startup entry \"" + e.name + "\" looks like it installs, builds, or migrates; that belongs in initialize or a command.", e.node.offset);
    if (/\bnohup\b|(?<![&>|])&(?![&>])|\b(?:while|until)\b[\s\S]*\bsleep\b/.test(e.command)) add("CD-START-002", "warning", "Startup entry \"" + e.name + "\" backgrounds or polls; run the server in the foreground and declare its port.", e.node.offset);
    if (!e.declaresPort && DEV.test(e.command)) add("CD-START-003", "warning", "Startup entry \"" + e.name + "\" looks like a server but declares no port, so it is never ready.", e.node.offset);
  }
  for (const phase of PHASES) {
    const s = scripts[phase];
    if (s && s.text.split(/\n|&&|\|\||;/).some((part) => DEV.test(part) && !INSTALL.test(part))) add("CD-LIFE-001", "warning", "scripts." + phase + " looks like it starts a dev server; a phase never starts a server, and it is killed at its timeout.", s.node.offset);
  }
  if (scripts.initialize && scripts.refresh) {
    const heavy = scripts.refresh.text.match(HEAVY);
    if (heavy && scripts.initialize.text.includes(heavy[0]) && !/\bif\b|\[\[?\s|\|\|\s*exit\b/.test(scripts.refresh.text)) add("CD-LIFE-002", "info", "scripts.refresh repeats \"" + heavy[0] + "\" from initialize; refresh runs on most boots, so keep it to what a moved checkout needs.", scripts.refresh.node.offset);
  }

  const ignored = new Set(["node_modules", ".venv", "venv", "dist", "build", "out", "target", ...(statSync(join(root, ".gitignore"), { throwIfNoEntry: false })?.isFile() ? readFileSync(join(root, ".gitignore"), "utf8").split("\n").map((l) => l.trim().replace(/^\/|\/$/g, "")) : [])]);
  const exists = (rel: string) => {
    const p = resolve(root, rel);
    return !p.startsWith(root + sep) || ignored.has(rel.replace(/^\.\//, "").split("/")[0]) || ignored.has(rel.replace(/^\.\//, "")) || existsSync(p);
  };
  const pkgPath = join(root, "package.json");
  const pkg = existsSync(pkgPath) && realpathSync(pkgPath).startsWith(realpathSync(root) + sep) ? safeJson(readFileSync(pkgPath, "utf8")) : undefined;
  const pkgScripts = pkg === undefined ? undefined : pkg.scripts;
  const locks = Object.entries(LOCKS).filter(([, names]) => names.some((n) => existsSync(join(root, n)))).map(([pm]) => pm);

  const commands = [
    ...PHASES.flatMap((p) => (scripts[p] ? [{ text: scripts[p].text, offset: scripts[p].node.offset }] : [])),
    ...entries.map((e) => ({ text: e.command, offset: e.node.offset })),
  ];
  for (const c of commands) {
    for (const tokens of segments(c.text)) {
      const [head, arg] = tokens;
      const path = scriptPath(tokens);
      if (path && !exists(path)) add("CD-REPO-001", existsSync(dirname(resolve(root, path))) ? "error" : "warning", "References " + path + ", which does not exist in the repository" + (existsSync(dirname(resolve(root, path))) ? "." : " unless a setup step creates it."), c.offset);
      const scoped = tokens.some((t) => SCOPED.has(t));
      const lock = LOCKS[head];
      if (lock && !scoped && locks.length && !locks.includes(head) && isInstall(tokens)) add("CD-REPO-002", "warning", "Runs " + head + " " + (arg ?? "") + " but the repository's lockfile is for " + locks.join(", ") + ".", c.offset);
      const inv = lock && !scoped ? invocation(tokens) : undefined;
      if (!inv) continue;
      if (pkgScripts && !Object.hasOwn(pkgScripts, inv.script)) add("CD-REPO-003", "warning", "Runs " + inv.pm + " script \"" + inv.script + "\" but package.json has no such script.", c.offset);
    }
  }

  const init = scripts.initialize;
  if (init && (pkgScripts || locks.length) && !segments(init.text).some(scriptPath) && !JS_INSTALL.test(init.text)) add("CD-REPO-004", "warning", "The repository has JavaScript dependencies but scripts.initialize has no install step.", init.node.offset);

  for (const pattern of SECRETS) {
    for (const m of text.matchAll(pattern)) add("CD-SECRET-001", "error", "Secret-looking literal committed in setup; reference a Capy environment variable instead.", m.index);
  }

  if (pkgScripts) {
    for (const name of ["test", "lint", "typecheck"]) {
      if (!Object.hasOwn(pkgScripts, name)) continue;
      const covered = entries.some((e) => e.list === "commands" && (e.name === name || new RegExp("\\b" + name + "\\b").test(e.command)));
      if (!covered) add("CD-CMD-001", "info", "package.json has a \"" + name + "\" script but no Capy command runs it.", findNodeAtLocation(tree, ["commands"])?.offset ?? tree.offset);
    }
  }

  return findings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0));
}

function safeJson(text: string): { scripts: Record<string, unknown> } | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    const scripts = typeof parsed === "object" && parsed !== null && "scripts" in parsed ? parsed.scripts : {};
    return { scripts: typeof scripts === "object" && scripts !== null && !Array.isArray(scripts) ? (scripts as Record<string, unknown>) : {} };
  } catch {
    return undefined;
  }
}

function segments(command: string): string[][] {
  const result: string[][] = [];
  for (const raw of command.split(/\n|&&|\|\||;|\|/)) {
    const tokens = raw.trim().replace(/^[({]\s*/, "").split(/\s+/).filter(Boolean);
    while (tokens.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0]) || tokens[0] === "exec" || tokens[0] === "sudo")) tokens.shift();
    if (!tokens.length || tokens[0].startsWith("#")) continue;
    if (tokens[0] === "cd" || tokens[0] === "pushd") break;
    result.push(tokens.map((t) => t.replace(/^["']|["')}]+$/g, "")));
  }
  return result;
}

function scriptPath(tokens: string[]): string | undefined {
  const [head, arg] = tokens;
  const local = (p: string | undefined) => p !== undefined && !/^[-/~$]/.test(p) && !/[*?$\x60{}]/.test(p);
  if (head.startsWith("./") && local(head)) return head;
  if (["bash", "sh", "zsh", "source", ".", "python", "python3", "node"].includes(head) && local(arg) && /\/|\.\w+$/.test(arg)) return arg;
  const file = tokens.findIndex((t) => t === "-f" || t === "--file");
  if (tokens.includes("compose") && file > 0 && local(tokens[file + 1])) return tokens[file + 1];
  return undefined;
}

function isInstall(tokens: string[]): boolean {
  const [head, verb, ...rest] = tokens;
  if (head === "yarn" && (verb === undefined || verb.startsWith("-"))) return true;
  if (!["install", "i", "ci"].includes(verb ?? "")) return false;
  return rest.every((t) => t.startsWith("-"));
}

function invocation(tokens: string[]): Invocation | undefined {
  const [pm, verb, script] = tokens;
  if (verb === undefined || verb.startsWith("-") || verb.includes("$")) return undefined;
  if (verb === "run" || verb === "run-script") return script && !script.startsWith("-") && !script.includes("$") ? { pm, script } : undefined;
  if (verb === "test" || verb === "start") return pm === "bun" ? undefined : { pm, script: verb };
  if (pm === "npm" || pm === "bun" || BUILTINS.has(verb)) return undefined;
  return { pm, script: verb };
}
