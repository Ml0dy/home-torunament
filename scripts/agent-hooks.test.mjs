// Tests the agent hooks (.claude/hooks/check.mjs) in a throwaway repository: a hook that fails silently looks like a passing one.
// ESLint and the type check are stubs that look for a marker; git, Node's test runner and the hook are real.

import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const PROJECT = path.resolve(import.meta.dirname, "..");
const temp = realpathSync(mkdtempSync(path.join(tmpdir(), "agent-hooks-")));
after(() => {
  rmSync(temp, { recursive: true, force: true });
});

// Set by git when the tests run inside one of its hooks; it would point the throwaway repositories at this one.
const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, env: baseEnv });

function write(root, file, text) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

const stub = (marker, message) => `#!/bin/sh
echo ran >> "$(dirname "$0")/${marker}.log"
while [ $# -gt 0 ] && [ "$1" != "--" ]; do shift; done # options end at "--", files follow
[ $# -gt 0 ] && shift
if grep -rl ${marker} ${marker === "LINT_ERROR" ? '"$@"' : "src"} 2>/dev/null; then printf "${message}\\n"; exit 1; fi
exit 0
`;

function createRepo(name) {
  const root = path.join(temp, name);
  mkdirSync(root);
  git(root, "init", "-q", "-b", "main");
  cpSync(path.join(PROJECT, ".claude/hooks"), path.join(root, ".claude/hooks"), { recursive: true });
  write(root, ".gitignore", "node_modules/\n");
  write(root, "src/sum.ts", "export const sum = (a: number, b: number) => a + b;\n");
  write(root, "src/other.ts", "export const other = 1;\n");
  write(
    root,
    "scripts/sum.test.mjs",
    'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { sum } from "../src/sum.ts";\ntest("adds", () => assert.equal(sum(2, 3), 5));\n',
  );
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "start");
  installStubs(root);
  return root;
}

function installStubs(root) {
  write(root, "node_modules/.bin/eslint", stub("LINT_ERROR", "stub lint problem"));
  write(root, "node_modules/.bin/astro", stub("TYPE_ERROR", "\\033[91mstub type\\033[0m problem"));
  execFileSync("chmod", ["+x", "node_modules/.bin/eslint", "node_modules/.bin/astro"], { cwd: root });
}

function start(command, args, { cwd, payload, env = {} }) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: { ...baseEnv, TMPDIR: temp, ...env } });
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (code) => resolve({ code, stderr }));
    child.stdin.end(typeof payload === "string" ? payload : JSON.stringify(payload));
  });
}

const hook = (mode, root, payload, options = {}) =>
  start(process.execPath, [path.join(root, ".claude/hooks/check.mjs"), mode], { cwd: root, payload, ...options });
const edit = (root, file, extra = {}) =>
  hook("edit", root, { cwd: root, tool_name: "Edit", tool_input: { file_path: file }, ...extra });
const stop = (root, extra = {}) => hook("stop", root, { cwd: root, stop_hook_active: false, ...extra });

const BROKEN_SUM = "export const sum = (a: number, b: number) => a - b;\n";

test("edit: a lint error reaches the agent and names the file", async () => {
  const root = createRepo("edit-lint");
  write(root, "src/other.ts", "// LINT_ERROR\n");
  const { code, stderr } = await edit(root, path.join(root, "src/other.ts"));
  assert.equal(code, 2);
  assert.match(stderr, /src\/other\.ts/);
  assert.match(stderr, /stub lint problem/);
});

test("edit: broken logic fails the test that imports it, and mentions the RED step", async () => {
  const root = createRepo("edit-test");
  write(root, "src/sum.ts", BROKEN_SUM);
  const { code, stderr } = await edit(root, "src/sum.ts");
  assert.equal(code, 2);
  assert.match(stderr, /scripts\/sum\.test\.mjs/);
  assert.match(stderr, /RED step of TDD/);
});

test("edit: a problem in a file the agent did not edit is not reported", async () => {
  const root = createRepo("edit-scope");
  write(root, "src/sum.ts", `${BROKEN_SUM}// LINT_ERROR\n`);
  assert.deepEqual(await edit(root, path.join(root, "src/other.ts")), { code: 0, stderr: "" });
});

test("edit: nothing to check passes silently", async () => {
  const root = createRepo("edit-skip");
  write(root, "README.md", "LINT_ERROR\n");
  const results = await Promise.all([
    edit(root, path.join(root, "src/sum.ts")),
    edit(root, path.join(root, "README.md")),
    edit(root, path.join(root, "src/missing.ts")),
    hook("edit", root, {}),
    hook("edit", root, "not json"),
    hook("edit", root, ""),
  ]);
  for (const result of results) assert.deepEqual(result, { code: 0, stderr: "" });
});

test("edit: a file from another repository is skipped", async () => {
  const root = createRepo("edit-own");
  const other = createRepo("edit-foreign");
  write(other, "src/other.ts", "// LINT_ERROR\n");
  assert.equal((await edit(root, path.join(other, "src/other.ts"))).code, 0);
});

test("stop: catches files changed by a shell command and reports every failure at once", async () => {
  const root = createRepo("stop-all");
  write(root, "src/new.ts", "// LINT_ERROR TYPE_ERROR\n");
  write(root, "src/sum.ts", BROKEN_SUM);
  const { code, stderr } = await stop(root);
  assert.equal(code, 2);
  assert.match(stderr, /src\/new\.ts/);
  for (const text of [/stub lint problem/, /stub type problem/, /Unit tests fail/]) assert.match(stderr, text);
});

test("stop: sends the agent back only once", async () => {
  const root = createRepo("stop-retry");
  write(root, "src/new.ts", "// LINT_ERROR\n");
  assert.equal((await stop(root)).code, 2);
  assert.equal((await stop(root, { stop_hook_active: true })).code, 0);
});

test("stop: runs no check when no code changed", async () => {
  const root = createRepo("stop-idle");
  write(root, "notes.md", "text\n");
  assert.deepEqual(await stop(root), { code: 0, stderr: "" });
  assert.deepEqual(await hook("stop", root, "not json"), { code: 0, stderr: "" });
  assert.equal(existsSync(path.join(root, "node_modules/.bin/TYPE_ERROR.log")), false);
});

test("stop: a clean change passes after the checks really ran", async () => {
  const root = createRepo("stop-clean");
  write(root, "src/new.ts", "export const fine = 1;\n");
  assert.deepEqual(await stop(root), { code: 0, stderr: "" });
  assert.equal(existsSync(path.join(root, "node_modules/.bin/TYPE_ERROR.log")), true);
  assert.equal(existsSync(path.join(root, "node_modules/.bin/LINT_ERROR.log")), true);
});

test("missing dependencies are a failure, not a pass", async () => {
  const root = createRepo("no-tools");
  rmSync(path.join(root, "node_modules"), { recursive: true });
  write(root, "src/other.ts", "export const other = 2;\n");
  for (const result of [await edit(root, "src/other.ts"), await stop(root)]) {
    assert.equal(result.code, 2);
    assert.match(result.stderr, /npm ci/);
  }
});

test("worktrees: each checkout is checked on its own, and an edited one is swept at the end of the turn", async () => {
  const main = createRepo("tree-main");
  const tree = path.join(temp, "tree-second");
  git(main, "worktree", "add", "-q", tree);
  installStubs(tree);
  write(tree, "src/other.ts", "// LINT_ERROR\n");
  assert.equal((await stop(main, { session_id: "one" })).code, 0);
  assert.equal((await edit(main, path.join(tree, "src/other.ts"), { session_id: "one" })).code, 2);
  assert.match((await stop(main, { session_id: "one" })).stderr, /src\/other\.ts/);
});

test("the commands in .claude/settings.json find the hook from a subfolder", async () => {
  const root = createRepo("settings");
  write(root, "src/other.ts", "// LINT_ERROR\n");
  const { hooks } = JSON.parse(readFileSync(path.join(PROJECT, ".claude/settings.json"), "utf8"));
  const [onEdit] = hooks.PostToolUse;
  assert.match("Write", new RegExp(`^(${onEdit.matcher})$`));
  assert.match("Edit", new RegExp(`^(${onEdit.matcher})$`));
  const cwd = path.join(root, "src");
  const payload = { cwd, stop_hook_active: false, tool_input: { file_path: "other.ts" } };
  for (const entry of [onEdit.hooks[0], hooks.Stop[0].hooks[0]]) {
    assert.ok(entry.timeout <= 120, "timeout is in seconds");
    const { code, stderr } = await start("sh", ["-c", entry.command], {
      cwd,
      payload,
      env: { CLAUDE_PROJECT_DIR: "/nonexistent" },
    });
    assert.equal(code, 2);
    assert.match(stderr, /stub lint problem/);
  }
});
