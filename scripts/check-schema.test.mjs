// Tests the comparison of two schema dumps: a difference it misses would let a manual change in production go unnoticed.
// The dumps are small, but written the way `supabase db dump --schema public` writes them.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { compareSchemas } from "./check-schema.mjs";

const TABLE = `CREATE TABLE IF NOT EXISTS "public"."tournaments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL
);`;
const POLICY = `CREATE POLICY "Organizers read their own tournaments" ON "public"."tournaments" FOR SELECT TO "authenticated" USING (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));`;
const FUNCTION = `CREATE OR REPLACE FUNCTION "public"."touch"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  -- Don't skip the lock; it keeps the order.
  perform 1 from public.tournaments where id = p_id for update;

  update public.tournaments set name = 'a;b' where id = p_id;
end;
$$;`;
const GRANT_SELECT = `GRANT SELECT ON TABLE "public"."tournaments" TO "authenticated";`;
const GRANT_UPDATE = `GRANT UPDATE ON TABLE "public"."tournaments" TO "authenticated";`;

const temp = mkdtempSync(path.join(tmpdir(), "check-schema-"));
after(() => {
  rmSync(temp, { recursive: true, force: true });
});

/** Runs the script the way the deployment does. */
function runCheck(expected, actual) {
  const files = [path.join(temp, "expected.sql"), path.join(temp, "actual.sql")];
  writeFileSync(files[0], expected);
  writeFileSync(files[1], actual);
  return spawnSync(process.execPath, [path.join(import.meta.dirname, "check-schema.mjs"), ...files], {
    encoding: "utf8",
  });
}

const dump = (...statements) => `\n\n${statements.join("\n\n\n")}\n`;
const BASE = [FUNCTION, TABLE, POLICY, GRANT_SELECT];
const SAME = { missing: [], extra: [] };

test("a privilege added in production is extra", () => {
  assert.deepEqual(compareSchemas(dump(...BASE), dump(...BASE, GRANT_UPDATE)), { missing: [], extra: [GRANT_UPDATE] });
});

test("a privilege absent from production is missing", () => {
  assert.deepEqual(compareSchemas(dump(...BASE, GRANT_UPDATE), dump(...BASE)), { missing: [GRANT_UPDATE], extra: [] });
});

test("the same schema matches, also with privileges listed in another order", () => {
  assert.deepEqual(compareSchemas(dump(...BASE), dump(...BASE)), SAME);
  assert.deepEqual(
    compareSchemas(dump(...BASE, GRANT_UPDATE), dump(FUNCTION, TABLE, POLICY, GRANT_UPDATE, GRANT_SELECT)),
    SAME,
  );
});

test("a changed policy shows both versions", () => {
  const open = POLICY.replace(/USING .*;/, "USING (true);");
  assert.deepEqual(compareSchemas(dump(...BASE), dump(FUNCTION, TABLE, open, GRANT_SELECT)), {
    missing: [POLICY],
    extra: [open],
  });
});

for (const [change, from, to] of [
  ["code", "for update", "for share"],
  ["comment", "Don't skip", "Never skip"],
  ["order of lines", /( {2}perform.*\n)\n( {2}update.*\n)/, "$2\n$1"],
]) {
  test(`a function with a changed ${change} is shown whole, in both versions`, () => {
    const changed = FUNCTION.replace(from, to);
    assert.notEqual(changed, FUNCTION);
    assert.deepEqual(compareSchemas(dump(...BASE), dump(changed, TABLE, POLICY, GRANT_SELECT)), {
      missing: [FUNCTION],
      extra: [changed],
    });
  });
}

test("a table created by hand is extra", () => {
  const notes = TABLE.replace("tournaments", "notes");
  assert.deepEqual(compareSchemas(dump(...BASE), dump(...BASE, notes)), { missing: [], extra: [notes] });
});

for (const [name, statement] of [
  ["session settings", "SET statement_timeout = 0;"],
  ["the search path of the session", "SELECT pg_catalog.set_config('search_path', '', false);"],
  [
    "default privileges",
    `ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";`,
  ],
  ["privileges given to service_role", `GRANT ALL ON TABLE "public"."tournaments" TO "service_role";`],
  ["privileges taken from service_role", `REVOKE ALL ON TABLE "public"."tournaments" FROM "service_role";`],
  ["the owner of the schema", `ALTER SCHEMA "public" OWNER TO "pg_database_owner";`],
  ["the comment on the schema", `COMMENT ON SCHEMA "public" IS 'standard public schema';`],
]) {
  test(`ignored on either side: ${name}`, () => {
    assert.deepEqual(compareSchemas(dump(statement, ...BASE), dump(...BASE)), SAME);
    assert.deepEqual(compareSchemas(dump(...BASE), dump(statement, ...BASE)), SAME);
  });
}

for (const [name, statement] of [
  ["a privilege of anon", `GRANT SELECT ON TABLE "public"."tournaments" TO "anon";`],
  ["a privilege of everyone", `GRANT ALL ON FUNCTION "public"."touch"("p_id" "uuid") TO PUBLIC;`],
  ["the owner of a table", `ALTER TABLE "public"."tournaments" OWNER TO "service_role";`],
  ["a policy for service_role", POLICY.replace('"authenticated"', '"service_role"')],
]) {
  test(`not ignored: ${name}`, () => {
    assert.deepEqual(compareSchemas(dump(...BASE), dump(...BASE, statement)), { missing: [], extra: [statement] });
  });
}

for (const [name, broken] of [
  ["an empty dump", ""],
  ["a dump with settings only", "SET statement_timeout = 0;\n"],
  ["a dump without the tournaments table", dump(FUNCTION, POLICY, GRANT_SELECT)],
]) {
  test(`${name} is an error on either side, and on both`, () => {
    assert.throws(() => compareSchemas(broken, dump(...BASE)), /expected.*tournaments/i);
    assert.throws(() => compareSchemas(dump(...BASE), broken), /actual.*tournaments/i);
    assert.throws(() => compareSchemas(broken, broken), /tournaments/);
  });
}

test("a dump cut off in the middle of a statement differs", () => {
  const cut = GRANT_UPDATE.slice(0, 20);
  assert.deepEqual(compareSchemas(dump(...BASE, GRANT_UPDATE), dump(...BASE, cut)), {
    missing: [GRANT_UPDATE],
    extra: [cut],
  });
});

test("the command ends with 0 when the schemas match", () => {
  const { status, stderr } = runCheck(dump(...BASE), dump("SET lock_timeout = 0;", ...BASE));
  assert.equal(status, 0, stderr);
});

test("the command ends with 1 and says what production lacks and what it has on top", () => {
  const anon = GRANT_SELECT.replace("authenticated", "anon");
  const { status, stderr } = runCheck(dump(...BASE), dump(FUNCTION, TABLE, POLICY, anon));
  assert.equal(status, 1);
  assert.ok(stderr.includes(`MISSING in production:\n${GRANT_SELECT}`), stderr);
  assert.ok(stderr.includes(`EXTRA in production:\n${anon}`), stderr);
});

test("the command ends with 1 on an empty dump, also when both are empty", () => {
  assert.equal(runCheck(dump(...BASE), "").status, 1);
  assert.equal(runCheck("", "").status, 1);
});
