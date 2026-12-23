// RLS test: proves account isolation in the database itself, bypassing the app. Local Supabase only.
// Zero dependencies on purpose. SUPABASE_URL and SUPABASE_KEY come from `npx supabase status -o env` (API_URL, ANON_KEY).

const { SUPABASE_URL, SUPABASE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_KEY of the local Supabase.");
  process.exit(1);
}
if (!["127.0.0.1", "localhost"].includes(new URL(SUPABASE_URL).hostname)) {
  console.error("Refusing to run: SUPABASE_URL is not a local address.");
  process.exit(1);
}

async function request(path, { method = "GET", token = SUPABASE_KEY, body, prefer = "return=representation" } = {}) {
  const response = await fetch(SUPABASE_URL + path, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: prefer,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

async function signUp(label) {
  const email = `rls-${label}-${Date.now()}@example.com`;
  const { status, data } = await request("/auth/v1/signup", {
    method: "POST",
    body: { email, password: "Rls-Test-Passw0rd!" },
  });
  if (!data?.access_token) throw new Error(`Sign-up of account ${label} failed: ${status} ${JSON.stringify(data)}`);
  return { id: data.user.id, token: data.access_token };
}

let failed = 0;
function check(name, ok, actual) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) {
    failed++;
    console.log(`      got ${actual.status} ${JSON.stringify(actual.data)}`);
  }
}

const TABLE = "/rest/v1/tournaments";
const PERMISSION_DENIED = "42501";
const CHECK_VIOLATION = "23514";
const [a, b] = await Promise.all([signUp("a"), signUp("b")]);
const create = (token, body) => request(TABLE, { method: "POST", token, body });

const created = await create(a.token, { name: "Ping-pong" });
const row = created.data?.[0];
check(
  "A creates a tournament and the database sets A as owner",
  created.status === 201 && row?.owner_id === a.id,
  created,
);
if (!row?.id) process.exit(1); // The remaining checks would pass or fail for the wrong reason.
const rowPath = `${TABLE}?id=eq.${row.id}`;

const ownRead = await request(rowPath, { token: a.token });
check("A reads own tournament", ownRead.status === 200 && ownRead.data.length === 1, ownRead);

const foreignRead = await request(rowPath, { token: b.token });
check("B gets no row for A's tournament", foreignRead.status === 200 && foreignRead.data.length === 0, foreignRead);

const foreignList = await request(TABLE, { token: b.token });
check("B's list is empty", foreignList.status === 200 && foreignList.data.length === 0, foreignList);

const update = await request(rowPath, { method: "PATCH", token: b.token, body: { name: "Przejęty" } });
check("B cannot update A's tournament", update.data?.code === PERMISSION_DENIED, update);

const remove = await request(rowPath, { method: "DELETE", token: b.token });
check("B cannot delete A's tournament", remove.data?.code === PERMISSION_DENIED, remove);

// Here the missing grant on owner_id rejects the insert, before the insert policy is even evaluated.
// For a table where clients may set such a column, check the message too ("violates row-level security policy").
// return=minimal keeps the read policy from rejecting the returned row and masking the result.
const spoofed = await request(TABLE, {
  method: "POST",
  token: b.token,
  body: { name: "Podrzucony", owner_id: a.id },
  prefer: "return=minimal",
});
check("B cannot create a tournament owned by A", spoofed.data?.code === PERMISSION_DENIED, spoofed);

const ownList = await request(TABLE, { token: a.token });
check(
  "A still has exactly one, unchanged tournament",
  ownList.data?.length === 1 && ownList.data[0].name === "Ping-pong",
  ownList,
);

const anonRead = await request(TABLE);
check("anonymous user cannot read", anonRead.data?.code === PERMISSION_DENIED, anonRead);

const anonCreate = await request(TABLE, { method: "POST", body: { name: "Anonim" }, prefer: "return=minimal" });
check("anonymous user cannot create", anonCreate.data?.code === PERMISSION_DENIED, anonCreate);

for (const [label, name] of [
  ["empty", ""],
  ["81-character", "x".repeat(81)],
  ["untrimmed", " Ping-pong "],
]) {
  const rejected = await create(a.token, { name });
  check(`database rejects an ${label} name`, rejected.data?.code === CHECK_VIOLATION, rejected);
}
const longest = await create(a.token, { name: "x".repeat(80) });
check("database accepts an 80-character name", longest.status === 201, longest);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll RLS checks passed");
process.exit(failed ? 1 : 0);
