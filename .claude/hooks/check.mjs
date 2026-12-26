// Agent quality gate, run by Claude Code (.claude/settings.json). Tested by scripts/agent-hooks.test.mjs.
//   edit - after Write/Edit: lint the edited file and run the unit tests that import it.
//   stop - end of turn: lint every changed file, run all unit tests and the type check. One retry.
// Only exit 2 + stderr reaches the agent. Exit 0 means "checked and clean" or "nothing to check".

import { spawn } from "node:child_process";
import { appendFileSync, existsSync, globSync, mkdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|astro)$/;
const TYPE_CONFIG = /^(package\.json|tsconfig\.json|astro\.config\.mjs)$/;
const TESTS = "scripts/*.test.mjs";
const TDD_NOTE =
  "If this is the RED step of TDD (you just wrote the test and its code does not exist yet), this is expected: " +
  "check that it fails for the right reason and do not weaken the test. Otherwise fix the code.";

function run(command, args, cwd) {
  const env = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" };
  delete env.NODE_TEST_CONTEXT; // a nested `node --test` would report into its parent
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => resolve({ ok: false, output: `Could not run ${command}: ${error.message}` }));
    child.on("close", (code) => resolve({ ok: code === 0, output: stripVTControlCharacters(output).trim() }));
  });
}

async function git(cwd, ...args) {
  const { ok, output } = await run("git", args, cwd);
  return ok ? output : null;
}

async function check(title, command, args, root) {
  const { ok, output } = await run(command, args, root);
  if (ok) return null;
  const hint = output.includes("ENOENT") ? "\nDependencies are not installed here: run npm ci." : "";
  const shown = output.length > 6000 ? `${output.slice(0, 3000)}\n[...]\n${output.slice(-3000)}` : output;
  return `${title}:\n${shown}${hint}`;
}

// Formatting is left out: the pre-commit hook fixes it, so reporting it would only be noise.
const lint = (root, files) =>
  check(
    `ESLint errors (${files.join(", ")})`,
    path.join(root, "node_modules/.bin/eslint"),
    ["--quiet", "--no-warn-ignored", "--rule", "prettier/prettier: off", "--", ...files],
    root,
  );
const unitTests = (root, files) =>
  check(`Unit tests fail (${files.join(", ")}). ${TDD_NOTE}`, process.execPath, ["--test", ...files], root);
const types = (root) =>
  check("Type check fails", path.join(root, "node_modules/.bin/astro"), ["check", "--minimumSeverity", "error"], root);

function testsFor(root, file) {
  const tests = globSync(TESTS, { cwd: root });
  if (tests.includes(file)) return [file];
  const name = path.basename(file);
  return tests.filter((test) => readFileSync(path.join(root, test), "utf8").includes(`/${name}"`));
}

function report(problems, intro) {
  const found = problems.filter(Boolean);
  if (found.length === 0) return 0;
  process.stderr.write(`${intro}\n\n${found.join("\n\n")}\n`);
  return 2;
}

const registry = (input) => {
  const id = String(input.session_id ?? "").replace(/[^\w-]/g, "");
  return id ? path.join(tmpdir(), "claude-hooks", `${id}.roots`) : null;
};

async function onEdit(input, cwd) {
  const given = input.tool_input?.file_path;
  if (typeof given !== "string" || !CODE.test(given)) return 0;
  const absolute = path.resolve(cwd, given);
  if (!existsSync(absolute)) return 0;

  // The checkout comes from the edited file: it may be another worktree. Other repositories are skipped.
  const commonDir = ["rev-parse", "--path-format=absolute", "--git-common-dir"];
  const folder = path.dirname(absolute);
  const root = await git(folder, "rev-parse", "--show-toplevel");
  if (!root || (await git(folder, ...commonDir)) !== (await git(cwd, ...commonDir))) return 0;

  // The end-of-turn check also sweeps this checkout.
  const roots = registry(input);
  if (roots) {
    mkdirSync(path.dirname(roots), { recursive: true });
    appendFileSync(roots, `${root}\n`);
  }

  const file = path.relative(root, realpathSync(absolute));
  const tests = testsFor(root, file);
  return report(
    await Promise.all([lint(root, [file]), tests.length > 0 ? unitTests(root, tests) : null]),
    `Problems after editing ${file}:`,
  );
}

async function sweep(root) {
  // Read from git, so files rewritten by a shell command are covered too.
  const changed = await git(root, "-c", "core.quotePath=false", "diff", "--name-only", "HEAD");
  const added = await git(root, "-c", "core.quotePath=false", "ls-files", "--others", "--exclude-standard");
  const files = `${changed ?? ""}\n${added ?? ""}`
    .split("\n")
    .filter((file) => (CODE.test(file) && !file.startsWith(".claude/skills/")) || TYPE_CONFIG.test(file));
  if (files.length === 0) return [];
  const present = files.filter((file) => CODE.test(file) && existsSync(path.join(root, file)));
  const tests = globSync(TESTS, { cwd: root });
  return Promise.all([
    present.length > 0 ? lint(root, present) : null,
    tests.length > 0 ? unitTests(root, tests) : null,
    types(root),
  ]);
}

async function onStop(input, cwd) {
  // Already sent back once: let the agent finish instead of looping. Pre-commit and CI catch the rest.
  if (input.stop_hook_active === true) return 0;
  const roots = registry(input);
  const edited = roots && existsSync(roots) ? readFileSync(roots, "utf8").split("\n") : [];
  const own = await git(cwd, "rev-parse", "--show-toplevel");
  const problems = [];
  for (const root of new Set([own, ...edited])) {
    if (root && existsSync(root)) problems.push(...(await sweep(root)));
  }
  const code = report(problems, "Checks on the changed files failed. Fix them, or tell the user why they stay red:");
  if (code === 0 && roots) rmSync(roots, { force: true });
  return code;
}

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8")) ?? {};
} catch {
  // No readable payload: there is no edited file, and the end of turn uses the current directory.
}
const cwd = typeof input.cwd === "string" && existsSync(input.cwd) ? input.cwd : process.cwd();
try {
  process.exitCode = process.argv[2] === "stop" ? await onStop(input, cwd) : await onEdit(input, cwd);
} catch (error) {
  process.stderr.write(`The hook .claude/hooks/check.mjs itself failed: ${error.stack}\n`);
  process.exitCode = 2;
}
