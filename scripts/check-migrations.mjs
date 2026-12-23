// Checks that this branch only adds migrations on top of those in the base branch.
// Otherwise `supabase db push` refuses to run after the merge and blocks every deploy.
// Usage: node scripts/check-migrations.mjs <base git ref>. Compares commits, not uncommitted files.

import { execFileSync } from "node:child_process";
import path from "node:path";

const [baseRef] = process.argv.slice(2);
if (!baseRef) {
  console.error("Usage: node scripts/check-migrations.mjs <base git ref>");
  process.exit(1);
}

/** Map of file name to content hash. */
function migrationsAt(ref) {
  const output = execFileSync("git", ["ls-tree", "-z", ref, "supabase/migrations/"], { encoding: "utf8" });
  return new Map(
    output
      .split("\0")
      .filter((line) => line.endsWith(".sql"))
      .map((line) => {
        const [meta, file] = line.split("\t");
        return [path.basename(file), meta.split(" ")[2]];
      }),
  );
}

const versionOf = (name) => name.split("_")[0];

const base = migrationsAt(baseRef);
const head = migrationsAt("HEAD");
const latest = [...base.keys()].map(versionOf).sort().at(-1) ?? "";
const problems = [];

for (const [name, hash] of base) {
  if (!head.has(name))
    problems.push(`${name} was deleted or renamed; restore it and undo its effect in a new migration`);
  else if (head.get(name) !== hash) problems.push(`${name} was edited; restore it and add a new migration instead`);
}

const seen = new Set();
for (const name of head.keys()) {
  const version = versionOf(name);
  if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(name))
    problems.push(`${name} is not named YYYYMMDDHHmmss_short_description.sql`);
  if (seen.has(version)) problems.push(`${name} shares its timestamp with another migration`);
  seen.add(version);
  if (!base.has(name) && version <= latest)
    problems.push(`${name} is not later than ${latest}, the newest migration in the base branch; rename it`);
}

for (const problem of problems) console.error(`FAIL  ${problem}`);
if (!problems.length) console.log(`Migration history is fine (${base.size} in base, ${head.size - base.size} new)`);
process.exit(problems.length ? 1 : 0);
