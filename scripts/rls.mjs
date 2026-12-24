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

// --- Participants ---

const PARTICIPANTS = "/rest/v1/participants";
const UNIQUE_VIOLATION = "23505";
const LIMIT = 16;
const isLimitError = ({ data }) => data?.code === "P0001" && data.message === "participants_limit_reached";
const add = (token, tournamentId, name, prefer) =>
  request(PARTICIPANTS, { method: "POST", token, body: { tournament_id: tournamentId, name }, prefer });
const roster = (token, tournamentId) => request(`${PARTICIPANTS}?tournament_id=eq.${tournamentId}`, { token });

const added = await add(a.token, row.id, "łukasz");
const player = added.data?.[0];
check("A adds a participant", added.status === 201 && player?.name === "łukasz", added);
if (!player?.id) process.exit(1); // Same as above.
const playerPath = `${PARTICIPANTS}?id=eq.${player.id}`;

const renamed = await request(playerPath, { method: "PATCH", token: a.token, body: { name: "Łukasz" } });
check("A changes only the letter case of a name", renamed.data?.[0]?.name === "Łukasz", renamed);

const foreignRoster = await roster(b.token, row.id);
check("B gets no participants of A", foreignRoster.status === 200 && foreignRoster.data.length === 0, foreignRoster);

const foreignRename = await request(playerPath, { method: "PATCH", token: b.token, body: { name: "Przejęty" } });
check("B's rename matches no row", foreignRename.status === 200 && foreignRename.data.length === 0, foreignRename);

const foreignRemove = await request(playerPath, { method: "DELETE", token: b.token });
check("B's delete matches no row", foreignRemove.status === 200 && foreignRemove.data.length === 0, foreignRemove);

// Clients set tournament_id themselves, so only the message shows that the policy, not a grant, rejected the row.
const foreignAdd = await add(b.token, row.id, "Podrzucony", "return=minimal");
check(
  "RLS policy stops B from adding to A's tournament",
  foreignAdd.data?.code === PERMISSION_DENIED && foreignAdd.data.message.includes("row-level security policy"),
  foreignAdd,
);

const ownRoster = await roster(a.token, row.id);
check(
  "A's roster is unchanged after B's attempts",
  ownRoster.data?.length === 1 && ownRoster.data[0].name === "Łukasz",
  ownRoster,
);

const second = (await create(a.token, { name: "Drugi turniej" })).data[0];
const moved = await request(playerPath, { method: "PATCH", token: a.token, body: { tournament_id: second.id } });
check("A cannot move a participant to another tournament", moved.data?.code === PERMISSION_DENIED, moved);

for (const [label, options] of [
  ["read", {}],
  ["add", { method: "POST", body: { tournament_id: row.id, name: "Anonim" }, prefer: "return=minimal" }],
  ["rename", { method: "PATCH", body: { name: "Anonim" }, prefer: "return=minimal" }],
  ["delete", { method: "DELETE", prefer: "return=minimal" }],
]) {
  const denied = await request(options.method === "POST" ? PARTICIPANTS : playerPath, options);
  check(`anonymous user cannot ${label} participants`, denied.data?.code === PERMISSION_DENIED, denied);
}

const duplicate = await add(a.token, row.id, "ŁUKASZ");
check("duplicate in another letter case is rejected", duplicate.data?.code === UNIQUE_VIOLATION, duplicate);

const other = (await add(a.token, row.id, "Zoe")).data[0];
const clash = await request(`${PARTICIPANTS}?id=eq.${other.id}`, {
  method: "PATCH",
  token: a.token,
  body: { name: "łukasz" },
});
check("rename to a taken name is rejected", clash.data?.code === UNIQUE_VIOLATION, clash);

const accented = await add(a.token, row.id, "Zoé");
check("a name differing by an accent is accepted", accented.status === 201, accented);

const elsewhere = await add(a.token, second.id, "Łukasz");
check("the same name is accepted in another tournament", elsewhere.status === 201, elsewhere);

for (const [label, name] of [
  ["empty", ""],
  ["31-character", "x".repeat(31)],
  ["untrimmed", " Ania "],
  ["non-NFC", "Żaneta".normalize("NFD")],
]) {
  const rejected = await add(a.token, second.id, name);
  check(`database rejects a participant's ${label} name`, rejected.data?.code === CHECK_VIOLATION, rejected);
}
const longestName = await add(a.token, second.id, "ż".repeat(30));
check("database accepts a participant's 30-character name", longestName.status === 201, longestName);

const full = (await create(a.token, { name: "Pełny skład" })).data[0];
const players = (from, count) =>
  Array.from({ length: count }, (_, i) => ({ tournament_id: full.id, name: `Gracz ${from + i}` }));
const addMany = (body) => request(PARTICIPANTS, { method: "POST", token: a.token, body });

const tooMany = await addMany(players(1, LIMIT + 1));
check("17 participants in one request are rejected", isLimitError(tooMany), tooMany);

const almostFull = await addMany(players(1, LIMIT - 1));
check("15 participants in one request are accepted", almostFull.data?.length === LIMIT - 1, almostFull);

const lastPlace = await addMany(players(LIMIT, 1));
check("the 16th participant is accepted", lastPlace.status === 201, lastPlace);

// Batches of 9 keep the transactions open long enough to overlap; two of them would already exceed the limit.
// Single-row requests finish too quickly to reveal a missing lock.
const races = await Promise.all(
  Array.from({ length: 5 }, async (_, round) => {
    const contested = (await create(a.token, { name: `Wyścig ${round}` })).data[0];
    const batches = Array.from({ length: 4 }, (_, batch) =>
      Array.from({ length: 9 }, (_, i) => ({ tournament_id: contested.id, name: `Gracz ${batch}-${i}` })),
    );
    const results = await Promise.all(batches.map(addMany));
    return { results, size: (await roster(a.token, contested.id)).data.length };
  }),
);
check(
  "simultaneous writes cannot exceed the limit",
  races.every(({ results, size }) => size === 9 && results.filter(isLimitError).length === 3),
  { status: "roster sizes", data: races.map(({ size }) => size) },
);

const removed = await request(`${PARTICIPANTS}?id=eq.${almostFull.data?.[0]?.id}`, {
  method: "DELETE",
  token: a.token,
});
check("A deletes a participant", removed.data?.length === 1, removed);

const refill = await add(a.token, full.id, "Rezerwowy");
check("a freed place can be taken again", refill.status === 201, refill);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll RLS checks passed");
process.exit(failed ? 1 : 0);
