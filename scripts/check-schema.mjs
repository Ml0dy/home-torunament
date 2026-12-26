// Checks that the production database has the schema that the migrations create, so a manual change does not go unnoticed.
// Usage: node scripts/check-schema.mjs <expected.sql> <actual.sql>. Both are dumps from `supabase db dump --schema public`;
// the expected one comes from a local database with all migrations, the actual one from production. Connects to nothing.

import { readFileSync } from "node:fs";

// Differences between the local and the hosted Supabase that say nothing about our migrations.
const IGNORED = [
  /^SET /,
  /^SELECT pg_catalog\.set_config\(/,
  /^ALTER DEFAULT PRIVILEGES /,
  /^(GRANT|REVOKE) .* (TO|FROM) "service_role";$/, // the app does not use this role
  /^ALTER SCHEMA "public" OWNER TO /,
  /^COMMENT ON SCHEMA "public" IS /,
];

/** Splits a dump into statements. A semicolon inside a text, a quoted name or a function body does not end one. */
function statementsOf(sql) {
  const statements = [];
  let start = 0;
  for (const token of sql.matchAll(/'[^']*'|"[^"]*"|(\$\w*\$)[\s\S]*?\1|;/g)) {
    if (token[0] !== ";") continue;
    statements.push(sql.slice(start, token.index + 1));
    start = token.index + 1;
  }
  statements.push(sql.slice(start)); // a dump cut off in the middle must not look complete
  return statements
    .map((statement) => statement.trim())
    .filter((statement) => statement && !IGNORED.some((pattern) => pattern.test(statement)));
}

/** An empty or partial dump is an error, or a failed one would pass as "no differences". */
function readDump(sql, side) {
  const statements = statementsOf(sql);
  if (!statements.some((statement) => statement.startsWith('CREATE TABLE IF NOT EXISTS "public"."tournaments" (')))
    throw new Error(`The ${side} dump has no tournaments table, so it is empty or incomplete`);
  return statements;
}

/** Order does not matter: privileges are listed in the order in which they were given. */
export function compareSchemas(expectedSql, actualSql) {
  const expected = readDump(expectedSql, "expected");
  const actual = readDump(actualSql, "actual");
  return {
    missing: expected.filter((statement) => !actual.includes(statement)),
    extra: actual.filter((statement) => !expected.includes(statement)),
  };
}

function main([expectedFile, actualFile]) {
  if (!expectedFile || !actualFile) throw new Error("Usage: node scripts/check-schema.mjs <expected.sql> <actual.sql>");
  const { missing, extra } = compareSchemas(readFileSync(expectedFile, "utf8"), readFileSync(actualFile, "utf8"));
  for (const statement of missing) console.error(`MISSING in production:\n${statement}\n`);
  for (const statement of extra) console.error(`EXTRA in production:\n${statement}\n`);
  if (missing.length || extra.length)
    throw new Error(`Production differs from the migrations (${missing.length} missing, ${extra.length} extra)`);
  console.log("The production schema matches the migrations");
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`FAIL  ${error.message}`);
    process.exitCode = 1;
  }
}
