// RLS test: proves account isolation in the database itself, bypassing the app. Local Supabase only.
// Zero dependencies on purpose; Node runs the TypeScript file directly. The variables come from `npx supabase status -o env` (API_URL, ANON_KEY, SERVICE_ROLE_KEY).

import { drawSchedule } from "../src/lib/services/schedule.ts";

const { SUPABASE_URL, SUPABASE_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Set SUPABASE_URL, SUPABASE_KEY and SUPABASE_SERVICE_ROLE_KEY of the local Supabase.");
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

// --- Start and matches ---

const MATCHES = "/rest/v1/matches";
const isAppError = ({ data }, message) => data?.code === "P0001" && data.message === message;
const rpcStart = (token, tournamentId, matches) =>
  request("/rest/v1/rpc/start_tournament", {
    method: "POST",
    token,
    body: { p_tournament_id: tournamentId, p_matches: matches },
  });
const toMatches = (rounds) =>
  rounds.flatMap((round, i) => round.map(([first, second], j) => ({ round: i + 1, position: j + 1, first, second })));
const draw = (roster) => toMatches(drawSchedule(roster.map(({ id }) => id)));
const readMatches = (token, tournamentId) =>
  request(`${MATCHES}?tournament_id=eq.${tournamentId}&order=round,position`, { token });
const isStarted = async (tournamentId) =>
  (await request(`${TABLE}?id=eq.${tournamentId}`, { token: a.token })).data[0].started_at !== null;

/** A's new tournament with the given number of participants. */
async function prepare(size) {
  const { id } = (await create(a.token, { name: `Start ${size}` })).data[0];
  const names = Array.from({ length: size }, (_, i) => ({ tournament_id: id, name: `Gracz ${i + 1}` }));
  return { id, roster: (await addMany(names)).data };
}

const five = await prepare(5);
const fivePath = `${TABLE}?id=eq.${five.id}`;
const schedule = draw(five.roster);

const foreignStart = await rpcStart(b.token, five.id, schedule);
check("B cannot start A's tournament", isAppError(foreignStart, "tournament_not_found"), foreignStart);
const missingStart = await rpcStart(b.token, crypto.randomUUID(), schedule);
check(
  "a missing tournament gives B the same answer",
  missingStart.status === foreignStart.status &&
    JSON.stringify(missingStart.data) === JSON.stringify(foreignStart.data),
  missingStart,
);
const anonStart = await rpcStart(undefined, five.id, schedule);
check("anonymous user cannot start a tournament", anonStart.data?.code === PERMISSION_DENIED, anonStart);

const [m1, m2, m3] = schedule;
const directMatch = {
  tournament_id: five.id,
  round: 1,
  position: 1,
  first_participant_id: m1.first,
  second_participant_id: m1.second,
};
const directInsert = await request(MATCHES, { method: "POST", token: a.token, body: directMatch });
// The message shows that the grant is missing; without an insert policy RLS alone would answer with the same code.
check(
  "A cannot write matches directly",
  directInsert.data?.code === PERMISSION_DENIED && directInsert.data.message.includes("permission denied"),
  directInsert,
);
const directStart = await request(fivePath, {
  method: "PATCH",
  token: a.token,
  body: { started_at: "2026-01-01T00:00:00Z" },
});
check("A cannot set the start directly", directStart.data?.code === PERMISSION_DENIED, directStart);

const two = await prepare(2);
const twoPlayers = [{ round: 1, position: 1, first: two.roster[0].id, second: two.roster[1].id }];
const four = await prepare(4);
const replaced = (index, change) => schedule.map((match, i) => (i === index ? { ...match, ...change } : match));
// Everyone plays everyone once, but in too many rounds, so players pause more than once.
const stretched = schedule.map((match, i) => ({ ...match, round: i + 1, position: 1 }));
for (const [label, tournament, matches, message] of [
  ["2 participants", two, twoPlayers, "participants_too_few"],
  ["a missing match", five, schedule.slice(1), "schedule_invalid"],
  ["a repeated pair", five, replaced(1, { first: m1.second, second: m1.first }), "schedule_invalid"],
  // Matches 2 and 3 are in different rounds, so swapping them makes players play twice in a round.
  [
    "a player twice in a round",
    five,
    schedule.map((match, i) =>
      i === 1
        ? { ...m2, first: m3.first, second: m3.second }
        : i === 2
          ? { ...m3, first: m2.first, second: m2.second }
          : match,
    ),
    "schedule_invalid",
  ],
  ["too many rounds", five, stretched, "schedule_invalid"],
  ["two matches in one place", five, replaced(1, { position: 1 }), "schedule_invalid"],
  ["a player against themselves", five, replaced(0, { second: m1.first }), "schedule_invalid"],
  ["a round that is not a number", five, replaced(0, { round: "x" }), "schedule_invalid"],
  ["something other than a list", five, { round: 1 }, "schedule_invalid"],
  ["no matches", five, [], "roster_changed"],
  ["a missing player", five, draw(five.roster.slice(1)), "roster_changed"],
  ["a player of another tournament", five, draw([...five.roster.slice(1), four.roster[0]]), "roster_changed"],
]) {
  const rejected = await rpcStart(a.token, tournament.id, matches);
  check(`start with ${label} is rejected`, isAppError(rejected, message), rejected);
}
const nothingSaved = await readMatches(a.token, five.id);
check(
  "rejected starts leave no matches and no start",
  nothingSaved.data?.length === 0 && !(await isStarted(five.id)),
  nothingSaved,
);

const started = await rpcStart(a.token, five.id, schedule);
check("A starts own tournament", started.status === 204 && (await isStarted(five.id)), started);
const saved = await readMatches(a.token, five.id);
check(
  "A reads the schedule exactly as drawn",
  JSON.stringify(
    saved.data?.map((match) => ({
      round: match.round,
      position: match.position,
      first: match.first_participant_id,
      second: match.second_participant_id,
    })),
  ) === JSON.stringify(schedule),
  saved,
);
for (const size of [3, 4, LIMIT]) {
  const tournament = size === 4 ? four : await prepare(size);
  const result = await rpcStart(a.token, tournament.id, draw(tournament.roster));
  check(`a tournament with ${size} participants starts`, result.status === 204, result);
}

const redraw = await rpcStart(a.token, five.id, draw(five.roster));
check("a started tournament cannot be started again", isAppError(redraw, "tournament_already_started"), redraw);

const foreignMatches = await request(MATCHES, { token: b.token });
check("B sees no matches", foreignMatches.status === 200 && foreignMatches.data.length === 0, foreignMatches);
const anonMatches = await request(MATCHES);
check("anonymous user cannot read matches", anonMatches.data?.code === PERMISSION_DENIED, anonMatches);
for (const [label, options] of [
  ["change", { method: "PATCH", body: { round: 9 } }],
  ["delete", { method: "DELETE" }],
]) {
  const denied = await request(`${MATCHES}?tournament_id=eq.${five.id}`, { token: a.token, ...options });
  check(`A cannot ${label} matches`, denied.data?.code === PERMISSION_DENIED, denied);
}

const firstPlayer = `${PARTICIPANTS}?id=eq.${five.roster[0].id}`;
for (const [label, run] of [
  ["add", () => add(a.token, five.id, "Spóźniony")],
  ["rename", () => request(firstPlayer, { method: "PATCH", token: a.token, body: { name: "Inny" } })],
  ["delete", () => request(firstPlayer, { method: "DELETE", token: a.token })],
]) {
  const refused = await run();
  check(`after the start A cannot ${label} a participant`, isAppError(refused, "tournament_already_started"), refused);
}
const frozenForeignAdd = await add(b.token, five.id, "Podrzucony", "return=minimal");
check(
  "B still learns nothing about A's started tournament",
  frozenForeignAdd.data?.code === PERMISSION_DENIED,
  frozenForeignAdd,
);
const stillOpen = await add(a.token, second.id, "Nowy");
check("a tournament that has not started stays open", stillOpen.status === 201, stillOpen);

const doubleStarts = await Promise.all(
  Array.from({ length: 5 }, async () => {
    const { id, roster: players } = await prepare(LIMIT);
    const results = await Promise.all([1, 2, 3].map(() => rpcStart(a.token, id, draw(players))));
    return {
      wins: results.filter(({ status }) => status === 204).length,
      refusals: results.filter((result) => isAppError(result, "tournament_already_started")).length,
      matches: (await readMatches(a.token, id)).data.length,
    };
  }),
);
check(
  "of simultaneous starts exactly one succeeds",
  doubleStarts.every(({ wins, refusals, matches }) => wins === 1 && refusals === 2 && matches === 120),
  { status: "results", data: doubleStarts },
);

// Whoever comes first, a started tournament must have matches for exactly its final roster.
const changes = {
  add: ({ id }) => addMany(Array.from({ length: 9 }, (_, i) => ({ tournament_id: id, name: `Spóźniony ${i}` }))),
  delete: ({ roster: players }) =>
    request(`${PARTICIPANTS}?id=eq.${players[3].id}`, { method: "DELETE", token: a.token }),
};
for (const [label, change] of Object.entries(changes)) {
  const outcomes = await Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      const tournament = await prepare(7);
      const start = () => rpcStart(a.token, tournament.id, draw(tournament.roster));
      const [startResult, changeResult] =
        i % 2
          ? await Promise.all([start(), change(tournament)])
          : (await Promise.all([change(tournament), start()])).reverse();
      const matches = (await readMatches(a.token, tournament.id)).data;
      const players = new Set(matches.flatMap((match) => [match.first_participant_id, match.second_participant_id]));
      const final = (await roster(a.token, tournament.id)).data;
      const startWon =
        startResult.status === 204 &&
        isAppError(changeResult, "tournament_already_started") &&
        matches.length === 21 &&
        final.length === 7 &&
        final.every(({ id }) => players.has(id));
      const changeWon =
        isAppError(startResult, "roster_changed") &&
        changeResult.status < 300 &&
        matches.length === 0 &&
        final.length !== 7;
      return { ok: startWon || changeWon, startResult, changeResult, matches: matches.length, roster: final.length };
    }),
  );
  check(
    `a start and a simultaneous ${label} never leave a schedule for another roster`,
    outcomes.every(({ ok }) => ok),
    { status: "failed", data: outcomes.filter(({ ok }) => !ok).slice(0, 2) },
  );
}

// The batch above is refused as a whole, so only single additions show whether each of them waits for the start.
// 15 participants, because saving 105 matches keeps the start open long enough for the additions to overlap with it.
const lateAdditions = await Promise.all(
  Array.from({ length: 6 }, async () => {
    const { id, roster: players } = await prepare(LIMIT - 1);
    const matches = draw(players);
    const additions = Array.from({ length: 6 }, async (_, i) => {
      await new Promise((resolve) => setTimeout(resolve, i * 3));
      return add(a.token, id, `Spóźniony ${i}`);
    });
    await Promise.all([rpcStart(a.token, id, matches), ...additions]);
    return { started: await isStarted(id), size: (await roster(a.token, id)).data.length };
  }),
);
check(
  "nobody joins a tournament while it starts",
  lateAdditions.every(({ started: hasStarted, size }) => size === (hasStarted ? LIMIT - 1 : LIMIT)),
  { status: "outcomes", data: lateAdditions },
);

// --- Deletion ---

const rpcDelete = (token, tournamentId, name) =>
  request("/rest/v1/rpc/delete_tournament", {
    method: "POST",
    token,
    body: { p_tournament_id: tournamentId, ...(name === undefined ? {} : { p_name: name }) },
  });

/** Everything stored for a tournament. RLS hides leftovers from their former owner, so only the service key can prove there are none. */
async function stored(tournamentId) {
  const [tournaments, players, matches] = await Promise.all(
    [`${TABLE}?id`, `${PARTICIPANTS}?tournament_id`, `${MATCHES}?tournament_id`].map(async (column) => {
      const { status, data } = await request(`${column}=eq.${tournamentId}&order=id`, {
        token: SUPABASE_SERVICE_ROLE_KEY,
      });
      if (status !== 200) throw new Error(`The service key cannot read: ${status} ${JSON.stringify(data)}`);
      return data;
    }),
  );
  return { tournaments, players, matches };
}
const sizes = ({ tournaments, players, matches }) => [tournaments.length, players.length, matches.length].join();
const NOTHING = "0,0,0";

const unstarted = await prepare(3);
const before = sizes(await stored(unstarted.id));
const deleted = await rpcDelete(a.token, unstarted.id);
const after = sizes(await stored(unstarted.id));
check(
  "A deletes own tournament before the start without its name, with the roster",
  before === "1,3,0" && deleted.status === 204 && after === NOTHING,
  { ...deleted, data: { answer: deleted.data, before, after } },
);

/** A new tournament of the given account, started, with 3 participants and 3 matches. */
async function prepareStarted(token, name) {
  const { id } = (await create(token, { name })).data[0];
  const players = [];
  for (const player of ["Ala", "Olek", "Ewa"]) players.push((await add(token, id, player)).data[0]);
  const result = await rpcStart(token, id, draw(players));
  if (result.status !== 204) throw new Error(`Start failed: ${result.status} ${JSON.stringify(result.data)}`);
  return id;
}
const STARTED = "1,3,3";
const sameAnswer = (x, y) => x.status === y.status && JSON.stringify(x.data) === JSON.stringify(y.data);

const NAME = "Żółty Ćwierćfinał";
const doomed = await prepareStarted(a.token, NAME);
const waiting = await prepare(3);
const missingDelete = await rpcDelete(b.token, crypto.randomUUID(), NAME);
check(
  "deleting a missing tournament says that it was not found",
  isAppError(missingDelete, "tournament_not_found"),
  missingDelete,
);
for (const [label, id, name] of [
  ["not started", waiting.id, undefined],
  ["started, without a name", doomed, undefined],
  ["started, with its name", doomed, NAME],
]) {
  const refused = await rpcDelete(b.token, id, name);
  check(`B gets the same answer for A's tournament (${label})`, sameAnswer(refused, missingDelete), refused);
}
const anonDelete = await rpcDelete(undefined, doomed, NAME);
check("anonymous user cannot delete a tournament", anonDelete.data?.code === PERMISSION_DENIED, anonDelete);
const directDelete = await request(`${TABLE}?id=eq.${doomed}`, { method: "DELETE", token: a.token });
check("A cannot delete a tournament directly", directDelete.data?.code === PERMISSION_DENIED, directDelete);

for (const [label, name] of [
  ["no name", undefined],
  ["an empty name", ""],
  ["another name", "Żółty Ćwierćfinał 2"],
  ["a name without Polish letters", "Zolty Cwiercfinal"],
]) {
  const refused = await rpcDelete(a.token, doomed, name);
  check(`a started tournament is not deleted with ${label}`, isAppError(refused, "tournament_name_mismatch"), refused);
}
const untouched = [sizes(await stored(doomed)), sizes(await stored(waiting.id))];
check("refused deletions change nothing", untouched.join(" ") === `${STARTED} 1,3,0`, {
  status: "sizes",
  data: untouched,
});

// Compared row by row, because equal counts could hide a wrong deletion.
const foreign = await prepareStarted(b.token, NAME);
const sibling = await prepareStarted(a.token, NAME);
const others = async () => JSON.stringify(await Promise.all([foreign, sibling, five.id, waiting.id].map(stored)));
const othersBefore = await others();

const deletedStarted = await rpcDelete(a.token, doomed, "  żółty ĆWIERĆFINAŁ ".normalize("NFD"));
const doomedLeft = sizes(await stored(doomed));
check(
  "A deletes a started tournament with its name in another letter case, and no row is left",
  deletedStarted.status === 204 && doomedLeft === NOTHING,
  { ...deletedStarted, data: { answer: deletedStarted.data, left: doomedLeft } },
);
const deletedAgain = await rpcDelete(a.token, doomed, NAME);
check("a deleted tournament looks like a missing one", sameAnswer(deletedAgain, missingDelete), deletedAgain);

// Two inner spaces, a non-breaking space and an invisible character, e.g. pasted from a chat: the page shows them as "Piątek z Żanetą".
const pasted = await prepareStarted(a.token, "Piątek  z\u00a0Żane\u200btą");
const retyped = await rpcDelete(a.token, pasted, "piątek z żanetą");
check("a started tournament is deleted with its name as the page shows it", retyped.status === 204, retyped);

const c = await signUp("c");
const orphan = await prepareStarted(c.token, NAME);
const orphanBefore = sizes(await stored(orphan));
const accountDeleted = await request(`/auth/v1/admin/users/${c.id}`, {
  method: "DELETE",
  token: SUPABASE_SERVICE_ROLE_KEY,
});
const orphanLeft = sizes(await stored(orphan));
check(
  "deleting an account with a started tournament leaves no row",
  accountDeleted.status === 200 && orphanBefore === STARTED && orphanLeft === NOTHING,
  { ...accountDeleted, data: { answer: accountDeleted.data, orphanBefore, orphanLeft } },
);
const othersAfter = await others();
check("other tournaments of A and B are untouched by all deletions", othersAfter === othersBefore, {
  status: "rows differ",
  data: null,
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Another device starts the tournament while this one still shows the question without a name.
// 15 participants keep the start open long enough to overlap; the delays move the deletion across it.
const startRaces = await Promise.all(
  Array.from({ length: 12 }, async (_, i) => {
    const { id, roster: players } = await prepare(LIMIT - 1);
    const matches = draw(players);
    const [startResult, deleteResult] = await Promise.all([
      rpcStart(a.token, id, matches),
      wait(i * 3).then(() => rpcDelete(a.token, id)),
    ]);
    const left = sizes(await stored(id));
    const startWon =
      startResult.status === 204 && isAppError(deleteResult, "tournament_name_mismatch") && left === "1,15,105";
    const deleteWon =
      deleteResult.status === 204 && isAppError(startResult, "tournament_not_found") && left === NOTHING;
    return { ok: startWon || deleteWon, startResult, deleteResult, left };
  }),
);
check(
  "a tournament started at the same time is never deleted without its name",
  startRaces.every(({ ok }) => ok),
  { status: "failed", data: startRaces.filter(({ ok }) => !ok).slice(0, 2) },
);

// An addition holds the advisory lock and then needs the tournament row; a deletion must not take them the other way round.
const FOREIGN_KEY_VIOLATION = "23503";
const additionRaces = await Promise.all(
  Array.from({ length: 12 }, async (_, i) => {
    const { id } = await prepare(3);
    const batch = (from) => Array.from({ length: 4 }, (_, j) => ({ tournament_id: id, name: `Nowy ${from}-${j}` }));
    const [deleteResult, ...additions] = await Promise.all([
      wait(i % 6).then(() => rpcDelete(a.token, id)),
      ...[1, 2, 3].map((from) => addMany(batch(from))),
    ]);
    const left = sizes(await stored(id));
    // Added before the deletion, added too late, or refused because the tournament was already gone.
    const isExpected = ({ status, data }) =>
      status === 201 || data?.code === FOREIGN_KEY_VIOLATION || data?.code === PERMISSION_DENIED;
    const ok = deleteResult.status === 204 && additions.every(isExpected) && left === NOTHING;
    return { ok, deleteResult, additions: additions.map(({ status, data }) => data?.message ?? status), left };
  }),
);
check(
  "a deletion and simultaneous additions never block each other and leave no row",
  additionRaces.every(({ ok }) => ok),
  { status: "failed", data: additionRaces.filter(({ ok }) => !ok).slice(0, 2) },
);

// --- Results ---

const played = await prepareStarted(a.token, "Wyniki");
const [match, openMatch] = (await readMatches(a.token, played)).data;
const matchPath = ({ id }) => `${MATCHES}?id=eq.${id}`;
const saveScore = (token, path, first, second) =>
  request(path, { method: "PATCH", token, body: { first_score: first, second_score: second } });
const scoreOf = ({ data }) =>
  Array.isArray(data) ? data.map((row) => `${row.first_score}:${row.second_score}`).join() : `error ${data?.code}`;

const scored = await saveScore(a.token, matchPath(match), 11, 7);
const scoredRead = await request(matchPath(match), { token: a.token });
check("A saves a result and reads exactly the same one", scoreOf(scoredRead) === "11:7", {
  status: scored.status,
  data: { saved: scored.data, read: scoredRead.data },
});

const openPath = matchPath(openMatch);
for (const [first, second] of [
  [0, 1],
  [999, 998],
]) {
  const { id } = (await readMatches(a.token, await prepareStarted(a.token, "Granica"))).data[0];
  const accepted = await saveScore(a.token, matchPath({ id }), first, second);
  check(`the result ${first}:${second} is accepted`, scoreOf(accepted) === `${first}:${second}`, accepted);
}

const INVALID_TEXT = "22P02";
for (const [label, first, second, code] of [
  ["a draw", 11, 11, CHECK_VIOLATION],
  ["a draw without points", 0, 0, CHECK_VIOLATION],
  ["a negative first score", -1, 5, CHECK_VIOLATION],
  ["a negative second score", 5, -1, CHECK_VIOLATION],
  ["a first score of 1000", 1000, 5, CHECK_VIOLATION],
  ["a second score of 1000", 5, 1000, CHECK_VIOLATION],
  ["only the first score", 11, null, CHECK_VIOLATION],
  ["only the second score", null, 11, CHECK_VIOLATION],
  ["a fraction", 1.5, 0, INVALID_TEXT],
]) {
  const rejected = await saveScore(a.token, openPath, first, second);
  check(`database rejects ${label}`, rejected.data?.code === code, rejected);
}

// The owner may write the result and nothing else, also when both come in one request.
for (const [column, value] of [
  ["round", 9],
  ["position", 9],
  ["first_participant_id", match.second_participant_id],
  ["second_participant_id", match.first_participant_id],
  ["tournament_id", five.id],
  ["id", crypto.randomUUID()],
]) {
  const denied = await request(openPath, {
    method: "PATCH",
    token: a.token,
    body: { first_score: 3, second_score: 1, [column]: value },
  });
  check(`A cannot change ${column} together with a result`, denied.data?.code === PERMISSION_DENIED, denied);
}

const foreignResult = await request(matchPath(match), { token: b.token });
check("B sees no result of A", foreignResult.status === 200 && foreignResult.data.length === 0, foreignResult);
const missingScore = await saveScore(b.token, matchPath({ id: crypto.randomUUID() }), 1, 0);
check(
  "saving a missing match matches no row",
  missingScore.status === 200 && scoreOf(missingScore) === "",
  missingScore,
);
for (const [label, path] of [
  ["a played match", matchPath(match)],
  ["an unplayed match", openPath],
]) {
  const refused = await saveScore(b.token, path, 1, 0);
  check(`B gets the same answer for ${label} of A`, sameAnswer(refused, missingScore), refused);
}
// It reaches for every match in the database; only the policy keeps it to B's own ones.
const sweeping = await saveScore(b.token, `${MATCHES}?round=gte.1`, 1, 0);
check(
  "B's save aimed at every match changes only B's own ones",
  sweeping.data?.length === 3 && sweeping.data.every((row) => row.tournament_id === foreign),
  { status: sweeping.status, data: sweeping.data?.length ?? sweeping.data },
);
const anonScore = await saveScore(undefined, openPath, 1, 0);
check("anonymous user cannot save a result", anonScore.data?.code === PERMISSION_DENIED, anonScore);
const anonResult = await request(matchPath(match));
check("anonymous user cannot read a result", anonResult.data?.code === PERMISSION_DENIED, anonResult);

const afterAttempts = await readMatches(a.token, played);
check(
  "after all refused attempts A's results are unchanged",
  scoreOf(afterAttempts) === "11:7,null:null,null:null",
  afterAttempts,
);

// The app saves a result only when the match has none, so a confirmed one never disappears silently.
const contested = await prepare(5);
await rpcStart(a.token, contested.id, draw(contested.roster));
const scoreRaces = await Promise.all(
  (await readMatches(a.token, contested.id)).data.map(async (contestedMatch) => {
    const path = `${matchPath(contestedMatch)}&first_score=is.null`;
    const results = await Promise.all([1, 2, 3, 4, 5].map((first) => saveScore(a.token, path, first, 0)));
    const winners = results.filter(({ status, data }) => status === 200 && data.length === 1);
    const final = scoreOf(await request(matchPath(contestedMatch), { token: a.token }));
    const ok = results.every(({ status }) => status === 200) && winners.length === 1 && scoreOf(winners[0]) === final;
    return { ok, winners: winners.map(scoreOf), final };
  }),
);
check(
  "of simultaneous different results exactly one is saved and stays",
  scoreRaces.length === 10 && scoreRaces.every(({ ok }) => ok),
  { status: "failed", data: scoreRaces.filter(({ ok }) => !ok).slice(0, 2) },
);

// Corrections and clearing use the same right as the first result.
const changedMatch = (await readMatches(a.token, await prepareStarted(a.token, "Korekta"))).data[0];
const changedPath = matchPath(changedMatch);
await saveScore(a.token, changedPath, 11, 7);
for (const [label, first, second] of [
  ["correct", 7, 11],
  ["clear", null, null],
]) {
  const refused = await saveScore(b.token, changedPath, first, second);
  const missing = await saveScore(b.token, matchPath({ id: crypto.randomUUID() }), first, second);
  check(
    `B cannot ${label} a result of A and gets the same answer as for a missing match`,
    sameAnswer(refused, missing),
    refused,
  );
  const denied = await saveScore(undefined, changedPath, first, second);
  check(`anonymous user cannot ${label} a result`, denied.data?.code === PERMISSION_DENIED, denied);
}
const halfCleared = await saveScore(a.token, changedPath, null, 7);
check("database rejects clearing only one side", halfCleared.data?.code === CHECK_VIOLATION, halfCleared);
const unchanged = await request(changedPath, { token: a.token });
check("after refused changes A's result is unchanged", scoreOf(unchanged) === "11:7", unchanged);
for (const [label, first, second] of [
  ["corrects", 7, 11],
  ["clears", null, null],
]) {
  await saveScore(a.token, changedPath, first, second);
  const read = await request(changedPath, { token: a.token });
  check(`A ${label} a result and reads exactly the same state`, scoreOf(read) === `${first}:${second}`, read);
}

// The app changes a result only while it is the one that the organizer saw.
for (const [label, changes] of [
  ["corrections", [1, 2, 3, 4, 5].map((first) => [first, 0])],
  [
    "a correction and a clearing",
    [
      [7, 11],
      [null, null],
    ],
  ],
]) {
  const { id, roster: players } = await prepare(5);
  await rpcStart(a.token, id, draw(players));
  const races = await Promise.all(
    (await readMatches(a.token, id)).data.map(async (row) => {
      await saveScore(a.token, matchPath(row), 11, 7);
      const path = `${matchPath(row)}&first_score=eq.11&second_score=eq.7`;
      const results = await Promise.all(changes.map(([first, second]) => saveScore(a.token, path, first, second)));
      const winners = results.filter(({ status, data }) => status === 200 && data.length === 1);
      const final = scoreOf(await request(matchPath(row), { token: a.token }));
      const ok = results.every(({ status }) => status === 200) && winners.length === 1 && scoreOf(winners[0]) === final;
      return { ok, winners: winners.map(scoreOf), final };
    }),
  );
  check(`of simultaneous ${label} exactly one succeeds and stays`, races.length === 10 && races.every(({ ok }) => ok), {
    status: "failed",
    data: races.filter(({ ok }) => !ok).slice(0, 2),
  });
}

// A save locks only its match, and a deletion takes the matches last, so neither may wait for the other in a circle.
const deletionRaces = await Promise.all(
  Array.from({ length: 6 }, async (_, i) => {
    const { id, roster: players } = await prepare(8);
    await rpcStart(a.token, id, draw(players));
    const saves = (await readMatches(a.token, id)).data.map((row, j) =>
      wait(j % 7).then(() => saveScore(a.token, matchPath(row), 1, 0)),
    );
    const [deleteResult, ...saveResults] = await Promise.all([
      wait(i * 2).then(() => rpcDelete(a.token, id, "Start 8")),
      ...saves,
    ]);
    const left = sizes(await stored(id));
    const ok = deleteResult.status === 204 && saveResults.every(({ status }) => status === 200) && left === NOTHING;
    const refused = saveResults.filter(({ status }) => status !== 200).slice(0, 1);
    return { ok, deleteResult, refused, left };
  }),
);
check(
  "a deletion and simultaneous results never block each other and leave no row",
  deletionRaces.every(({ ok }) => ok),
  { status: "failed", data: deletionRaces.filter(({ ok }) => !ok).slice(0, 2) },
);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll RLS checks passed");
process.exit(failed ? 1 : 0);
