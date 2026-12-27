// Smoke test: proves the built app, the Cloudflare adapter and the Supabase auth flow still work together,
// and that one account never sees or changes another account's tournaments, participants, schedules and results.
// Zero dependencies on purpose. Run against a live server: BASE_URL=http://localhost:4321 node scripts/smoke.mjs

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
// Hosted Supabase rejects example.com, so pass a real address there: SMOKE_EMAIL=you@domain.com -> you+smoke-<ts>@domain.com
const [emailUser, emailDomain] = (process.env.SMOKE_EMAIL ?? "").split("@");
const runId = Date.now();
const accountEmail = (tag) =>
  emailUser && emailDomain ? `${emailUser}+smoke-${tag}@${emailDomain}` : `smoke-${tag}@example.com`;
const email = accountEmail(runId);
const otherEmail = accountEmail(`${runId}-b`);
const password = "Smoke-Test-Passw0rd!";
const tournamentName = `Smoke ${runId}`;

// Each session keeps its own cookies, like a separate browser.
function createSession() {
  const jar = new Map();

  function storeCookies(response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair, ...attrs] = raw.split(";");
      const [name, ...rest] = pair.split("=");
      const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
      if (expired) jar.delete(name.trim());
      else jar.set(name.trim(), rest.join("="));
    }
  }

  return async function request(path, { method = "GET", form, json } = {}) {
    const response = await fetch(BASE_URL + path, {
      method,
      redirect: "manual",
      headers: {
        Cookie: [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "),
        Origin: BASE_URL,
        ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
        ...(json ? { "Content-Type": "application/json" } : {}),
      },
      body: form ? new URLSearchParams(form).toString() : json && JSON.stringify(json),
    });
    storeCookies(response);
    return {
      status: response.status,
      location: response.headers.get("location") ?? "",
      cacheControl: response.headers.get("cache-control") ?? "",
      body: await response.text(),
    };
  };
}

const request = createSession();
const otherAccount = createSession();
const anonymous = createSession();
const otherDevice = createSession();

const post = (session, path, form) => session(path, { method: "POST", form });
const NOT_FOUND = "Nie znaleziono turnieju";
const EMPTY_LIST = "Nie masz jeszcze turniejów";
const INJECTED_TEXT = "zadzwon-pod-numer";
let tournamentPath = "";
let foreignBody = "";

// Participants API: the optional arguments point at a missing or malformed address.
const MISSING_ID = crypto.randomUUID();
let participantId = "";
let foreignApiBody = "";
const add = (session, name, tournament = tournamentPath) =>
  session(`/api${tournament}/participants`, { method: "POST", json: { name } });
const rename = (session, name, { tournament = tournamentPath, id = participantId } = {}) =>
  session(`/api${tournament}/participants/${id}`, { method: "PATCH", json: { name } });
const remove = (session, { tournament = tournamentPath, id = participantId } = {}) =>
  session(`/api${tournament}/participants/${id}`, { method: "DELETE" });
const start = (session, participantIds, tournament = startedPath) =>
  session(`/api${tournament}/start`, { method: "POST", json: { participantIds } });
const deleteTournament = (session, tournament, json = {}) => session(`/api${tournament}`, { method: "DELETE", json });

// A separate tournament with 5 participants for the start.
const startedName = `Żółty  Start\u00a0${runId}`; // Two spaces and a non-breaking one, as if pasted.
const startedNameRetyped = `żółty start ${runId}`;
let startedPath = "";
const playerIds = [];
let schedule = "";
// Up to the first interactive component below it, because those get different ids on every page load.
const extractSchedule = (body) => body.slice(body.indexOf("schedule-heading")).split(/<astro-island|<\/main>/)[0];
// Deleted before the start.
let unstartedPath = "";
const alreadyStarted = { status: 409, includes: "tournament-started" };

// Results API: ids come from the schedule on the owner's page.
let matchIds = [];
let missingMatchBody = "";
const saveResult = (session, firstScore, secondScore, { tournament = startedPath, id = matchIds[0] } = {}) =>
  session(`/api${tournament}/matches/${id}/result`, { method: "POST", json: { firstScore, secondScore } });
/** `expected` is the result that the organizer saw, e.g. [11, 7]. */
const toExpected = ([firstScore, secondScore]) => ({ firstScore, secondScore });
const correctResult = (
  session,
  expected,
  firstScore,
  secondScore,
  { tournament = startedPath, id = matchIds[0] } = {},
) =>
  session(`/api${tournament}/matches/${id}/result`, {
    method: "PUT",
    json: { firstScore, secondScore, expected: toExpected(expected) },
  });
const clearResult = (session, expected, { tournament = startedPath, id = matchIds[0] } = {}) =>
  session(`/api${tournament}/matches/${id}/result`, { method: "DELETE", json: { expected: toExpected(expected) } });
const matchNotFound = { status: 404, body: () => missingMatchBody };
/** The answer lists all matches; this shows only the results, in playing order, e.g. "11:7 - -". */
const showResults = async (answer) => {
  const response = await answer;
  const { matches } = response.body.startsWith("{") ? JSON.parse(response.body) : {};
  const results = matches?.map((match) =>
    match.firstScore === null ? "-" : `${match.firstScore}:${match.secondScore}`,
  );
  return { ...response, body: results?.join(" ") ?? response.body };
};
const FIRST_RESULT = `11:7${" -".repeat(9)}`;

// The page after the first result. `firstMatch` comes from the answer of the API.
const playerNames = ["Ala", "Olek", "Żaneta", "Łukasz", "Ewa"];
let firstMatch;
const nameOf = (id) => playerNames[playerIds.indexOf(id)];
const toText = (html) =>
  html
    .replace(/<!--.*?-->/gs, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
/** The whole standings as text, to compare them before and after a series of changes. */
const showStandings = async (answer) => {
  const { status, location, body } = await answer;
  const standings = body.slice(body.indexOf("standings-heading"), body.indexOf("schedule-heading"));
  return { status, location, body: toText(standings.slice(standings.indexOf("<tbody"))) };
};
let standingsWithoutResults = "";
let standingsWithFirstResult = "";
/** The first row of the standings, the first match and the place of the match marked as next. */
const showProgress = async (answer) => {
  const { status, location, body } = await answer;
  const standings = body.slice(body.indexOf("standings-heading"), body.indexOf("schedule-heading"));
  const leader = standings.match(/<tbody.*?<tr[^>]*>(.*?)<\/tr>/s)?.[1] ?? "";
  const matches = [...extractSchedule(body).matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map(([, match]) => toText(match));
  const next = matches.findIndex((match) => match.includes("Najbliższy mecz")) + 1;
  return { status, location, body: `${toText(leader)} | ${matches[0]} | ${next}` };
};
const progressAfterFirstResult = {
  status: 200,
  body: () => {
    const { firstId, secondId } = firstMatch ?? {};
    return `1 ${nameOf(firstId)} 1 1 1 0 11 : 7 +4 | ${nameOf(firstId)} 11 : 7 ${nameOf(secondId)} Popraw | 2`;
  },
};

const notFound = { status: 404, body: () => foreignApiBody };

const steps = [
  ["home renders in Polish", () => request("/"), { status: 200, includes: "Załóż konto" }],
  ["dashboard redirects anonymous user", () => request("/dashboard"), { status: 302, location: "/auth/signin" }],
  [
    "signup rejects a malformed e-mail",
    () => post(anonymous, "/api/auth/signup", { email: "not-an-email", password }),
    { status: 302, location: "/auth/signup?error=email-invalid" },
  ],
  [
    "signup rejects a too short password",
    () => post(anonymous, "/api/auth/signup", { email, password: "12345" }),
    { status: 302, location: "/auth/signup?error=password-too-short" },
  ],
  [
    "signup creates account and opens the dashboard",
    () => post(request, "/api/auth/signup", { email, password }),
    { status: 302, location: "/dashboard" },
  ],
  [
    "signup rejects a taken e-mail",
    () => post(anonymous, "/api/auth/signup", { email, password }),
    { status: 302, location: "/auth/signup?error=account-exists" },
  ],
  [
    "signup explains the taken e-mail",
    () => anonymous("/auth/signup?error=account-exists"),
    { status: 200, includes: "Konto z tym adresem już istnieje." },
  ],
  ["signin page is in Polish", () => anonymous("/auth/signin"), { status: 200, includes: "Nie masz jeszcze konta?" }],
  [
    "signin never shows text from the address",
    () => anonymous(`/auth/signin?error=${INJECTED_TEXT}`),
    { status: 200, excludes: INJECTED_TEXT },
  ],
  [
    "signin survives a request that is not a form",
    () => anonymous("/api/auth/signin", { method: "POST", json: { email } }),
    { status: 302, location: "/auth/signin?error=failed" },
  ],
  [
    "signup survives a request that is not a form",
    () => anonymous("/api/auth/signup", { method: "POST", json: { email } }),
    { status: 302, location: "/auth/signup?error=failed" },
  ],
  ["e-mail confirmation page is gone", () => anonymous("/auth/confirm-email"), { status: 404 }],
  // From here on the session comes from the sign-up alone, without signing in.
  ["home recognizes the signed-in user", () => request("/"), { status: 200, includes: "Wyloguj się" }],
  ["dashboard starts with an empty list", () => request("/dashboard"), { status: 200, includes: EMPTY_LIST }],
  ["signed-in user skips the sign-in page", () => request("/auth/signin"), { status: 302, location: "/dashboard" }],
  ["signed-in user skips the sign-up page", () => request("/auth/signup"), { status: 302, location: "/dashboard" }],
  ["private pages are never cached", () => request("/dashboard"), { status: 200, cacheControl: "private, no-store" }],
  // Otherwise "back" after signing up shows the home page of a signed-out visitor.
  ["home is never cached", () => anonymous("/"), { status: 200, cacheControl: "private, no-store" }],
  [
    "blank tournament name is rejected",
    () => post(request, "/api/tournaments", { name: "   " }),
    { status: 302, location: "/dashboard?error=name-empty" },
  ],
  [
    "too long tournament name is rejected",
    () => post(request, "/api/tournaments", { name: "x".repeat(81) }),
    { status: 302, location: "/dashboard?error=name-too-long" },
  ],
  [
    "dashboard explains the rejected name",
    () => request("/dashboard?error=name-empty"),
    { status: 200, includes: "Podaj nazwę turnieju." },
  ],
  [
    "signed-in user creates a tournament",
    async () => {
      const response = await post(request, "/api/tournaments", { name: `  ${tournamentName}  ` });
      tournamentPath = response.location;
      return response;
    },
    { status: 302, location: "/tournaments/" },
  ],
  ["owner opens the tournament", () => request(tournamentPath), { status: 200, includes: tournamentName }],
  ["owner sees the tournament on the list", () => request("/dashboard"), { status: 200, includes: tournamentName }],
  [
    "anonymous user cannot open the tournament",
    () => anonymous(tournamentPath),
    { status: 302, location: "/auth/signin" },
  ],
  [
    "anonymous user cannot create a tournament",
    () => post(anonymous, "/api/tournaments", { name: "Anonim" }),
    { status: 302, location: "/auth/signin" },
  ],
  [
    "second account signs up",
    () => post(otherAccount, "/api/auth/signup", { email: otherEmail, password }),
    { status: 302, location: "/dashboard" },
  ],
  ["second account has an empty list", () => otherAccount("/dashboard"), { status: 200, includes: EMPTY_LIST }],
  [
    "second account gets 404 for the tournament",
    async () => {
      const response = await otherAccount(tournamentPath);
      foreignBody = response.body;
      return response;
    },
    { status: 404, includes: NOT_FOUND },
  ],
  [
    "missing tournament looks the same as someone else's",
    () => otherAccount(`/tournaments/${crypto.randomUUID()}`),
    { status: 404, body: () => foreignBody },
  ],
  [
    "malformed id looks the same as someone else's",
    () => otherAccount("/tournaments/not-an-id"),
    { status: 404, body: () => foreignBody },
  ],
  [
    "owner adds a participant, spaces are trimmed",
    async () => {
      const response = await add(request, "  Łukasz ");
      if (response.status === 201) participantId = JSON.parse(response.body).id;
      return response;
    },
    { status: 201, includes: '"name":"Łukasz"' },
  ],
  [
    "duplicate participant is rejected",
    () => add(request, " ŁUKASZ\u00a0"),
    { status: 409, includes: "To imię jest już w składzie" },
  ],
  ["blank participant name is rejected", () => add(request, "  "), { status: 400, includes: "Podaj imię" }],
  [
    "too long participant name is rejected",
    () => add(request, "x".repeat(31)),
    { status: 400, includes: "najwyżej 30 znaków" },
  ],
  [
    "participant name with a control character is rejected",
    () => add(request, "Ala\u0000"),
    { status: 400, includes: "name-invalid" },
  ],
  [
    "participant name of invisible characters is blank",
    () => add(request, "\u200b\ufeff"),
    { status: 400, includes: "name-empty" },
  ],
  [
    "invisible characters do not hide a duplicate",
    () => add(request, "Łukasz\u200b"),
    { status: 409, includes: "duplicate" },
  ],
  ["request without a name is rejected", () => add(request), { status: 400, includes: "invalid-request" }],
  [
    "owner renames the participant, both spellings of Ż are the same",
    () => rename(request, "Żaneta".normalize("NFD")),
    { status: 200, includes: '"name":"Żaneta"' },
  ],
  [
    "roster accepts 16 participants",
    async () => {
      let response;
      for (let i = 2; i <= 16; i++) response = await add(request, `Gracz ${i}`);
      return response;
    },
    { status: 201, includes: "Gracz 16" },
  ],
  ["17th participant is rejected", () => add(request, "Gracz 17"), { status: 409, includes: "Skład jest pełny" }],
  ["rename to a taken name is rejected", () => rename(request, "gracz 2"), { status: 409, includes: "duplicate" }],
  [
    "second account cannot add to the full roster and does not learn it exists",
    async () => {
      const response = await add(otherAccount, "Żaneta");
      foreignApiBody = response.body;
      return response;
    },
    { status: 404, includes: "Nie znaleziono" },
  ],
  ["adding to a missing tournament looks the same", () => add(request, "Ala", `/tournaments/${MISSING_ID}`), notFound],
  ["adding to a malformed address looks the same", () => add(request, "Ala", "/tournaments/not-an-id"), notFound],
  ["second account cannot rename the participant", () => rename(otherAccount, "Przejęty"), notFound],
  ["renaming a missing participant looks the same", () => rename(request, "Ala", { id: MISSING_ID }), notFound],
  ["renaming a malformed address looks the same", () => rename(request, "Ala", { id: "not-an-id" }), notFound],
  [
    "participant cannot be renamed through another tournament",
    () => rename(request, "Ala", { tournament: `/tournaments/${MISSING_ID}` }),
    notFound,
  ],
  [
    "participant cannot be deleted through another tournament",
    () => remove(request, { tournament: `/tournaments/${MISSING_ID}` }),
    notFound,
  ],
  ["second account cannot delete the participant", () => remove(otherAccount), notFound],
  ["deleting a missing participant looks the same", () => remove(request, { id: MISSING_ID }), notFound],
  ["deleting a malformed address looks the same", () => remove(request, { id: "not-an-id" }), notFound],
  ["anonymous user cannot add a participant", () => add(anonymous, "Anonim"), { status: 401 }],
  ["anonymous user cannot rename a participant", () => rename(anonymous, "Anonim"), { status: 401 }],
  ["anonymous user cannot delete a participant", () => remove(anonymous), { status: 401 }],
  ["owner deletes the participant", () => remove(request), { status: 204 }],
  ["deleted participant is gone", () => remove(request), notFound],
  [
    "signin rejects wrong password",
    () => post(otherDevice, "/api/auth/signin", { email, password: "wrong" }),
    { status: 302, location: "/auth/signin?error=invalid-credentials" },
  ],
  [
    "owner signs in on another device",
    () => post(otherDevice, "/api/auth/signin", { email, password }),
    { status: 302, location: "/dashboard" },
  ],
  [
    "roster is there after signing in again",
    () => otherDevice(tournamentPath),
    { status: 200, includes: "Usuń: Gracz 16" },
  ],
  [
    "second account still gets the same 404, without the roster",
    () => otherAccount(tournamentPath),
    { status: 404, body: () => foreignBody },
  ],
  [
    "owner creates a tournament with 2 participants",
    async () => {
      startedPath = (await post(request, "/api/tournaments", { name: startedName })).location;
      let response;
      for (const name of ["Ala", "Olek"]) {
        response = await add(request, name, startedPath);
        playerIds.push(JSON.parse(response.body).id);
      }
      return response;
    },
    { status: 201 },
  ],
  ["start with 2 participants is rejected", () => start(request, playerIds), { status: 409, includes: "too-few" }],
  [
    "roster grows to 5 participants",
    async () => {
      let response;
      for (const name of ["Żaneta", "Łukasz", "Ewa"]) {
        response = await add(request, name, startedPath);
        playerIds.push(JSON.parse(response.body).id);
      }
      return response;
    },
    { status: 201 },
  ],
  [
    "start with an outdated roster is rejected",
    () => start(request, playerIds.slice(1)),
    { status: 409, includes: "roster-changed" },
  ],
  ["start without a roster is rejected", () => start(request), { status: 400, includes: "invalid-request" }],
  [
    "start with a repeated participant is rejected",
    () => start(request, [...playerIds, playerIds[0]]),
    { status: 400, includes: "invalid-request" },
  ],
  ["second account cannot start the tournament", () => start(otherAccount, playerIds), notFound],
  [
    "starting a missing tournament looks the same",
    () => start(request, playerIds, `/tournaments/${MISSING_ID}`),
    notFound,
  ],
  ["starting a malformed address looks the same", () => start(request, playerIds, "/tournaments/not-an-id"), notFound],
  ["anonymous user cannot start the tournament", () => start(anonymous, playerIds), { status: 401 }],
  [
    "rejected starts leave the roster open",
    () => request(startedPath),
    { status: 200, includes: "Usuń: Ewa", excludes: "Terminarz" },
  ],
  ["dashboard has no label before the start", () => request("/dashboard"), { status: 200, excludes: "W trakcie" }],
  ["owner starts the tournament", () => start(request, playerIds), { status: 204 }],
  [
    "schedule replaces the roster editor",
    async () => {
      const response = await request(startedPath);
      schedule = extractSchedule(response.body);
      return response;
    },
    { status: 200, includes: "Uczestnicy: 5 · Mecze: 10 · Kolejki: 5", excludes: "Usuń: Ewa" },
  ],
  [
    "schedule lists 10 matches and everyone pauses once",
    () => {
      const pausing = [...schedule.matchAll(/Pauzuje: ([^\s<]+)/g)].map(([, name]) => name).sort();
      const matches = schedule.match(/<li/g)?.length;
      return { status: 200, location: "", body: `${matches} ${pausing.join(" ")}` };
    },
    { status: 200, body: () => ["Ala", "Ewa", "Olek", "Łukasz", "Żaneta"].sort().join(" ").replace(/^/, "10 ") },
  ],
  ["started tournament cannot be started again", () => start(request, playerIds), alreadyStarted],
  ["after the start nobody can be added", () => add(request, "Spóźniony", startedPath), alreadyStarted],
  [
    "after the start nobody can be renamed",
    () => rename(request, "Inny", { tournament: startedPath, id: playerIds[0] }),
    alreadyStarted,
  ],
  [
    "after the start nobody can be deleted",
    () => remove(request, { tournament: startedPath, id: playerIds[0] }),
    alreadyStarted,
  ],
  ["dashboard labels the started tournament", () => request("/dashboard"), { status: 200, includes: "W trakcie" }],
  [
    "another device shows the same schedule",
    async () => {
      const response = await otherDevice(startedPath);
      return { ...response, body: extractSchedule(response.body) };
    },
    { status: 200, body: () => schedule },
  ],
  [
    "second account gets the same 404 for the started tournament",
    () => otherAccount(startedPath),
    { status: 404, body: () => foreignBody },
  ],
  ["second account cannot start it again either", () => start(otherAccount, playerIds), notFound],
  [
    "schedule names all 10 matches",
    async () => {
      const { body } = await request(startedPath);
      matchIds = [...body.matchAll(/id="match-([^"]+)"/g)].map(([, id]) => id);
      return { status: 200, location: "", body: String(matchIds.length) };
    },
    { status: 200, body: () => "10" },
  ],
  [
    "standings list all players before the first result",
    async () => {
      const response = await showStandings(request(startedPath));
      standingsWithoutResults = response.body;
      return response;
    },
    { status: 200, includes: "1 Ala 0 0 0 0 0 : 0 0" },
  ],
  [
    "result of a missing match is refused",
    async () => {
      const response = await saveResult(request, 11, 7, { id: MISSING_ID });
      missingMatchBody = response.body;
      return response;
    },
    { status: 404, includes: '"error":"not-found"' },
  ],
  ["second account cannot save a result", () => saveResult(otherAccount, 11, 7), matchNotFound],
  ["anonymous user cannot save a result", () => saveResult(anonymous, 11, 7), { status: 401 }],
  [
    "result cannot be saved through another tournament",
    () => saveResult(request, 11, 7, { tournament: tournamentPath }),
    matchNotFound,
  ],
  [
    "result under a malformed match address looks the same",
    () => saveResult(request, 11, 7, { id: "not-an-id" }),
    matchNotFound,
  ],
  [
    "result under a malformed tournament address looks the same",
    () => saveResult(request, 11, 7, { tournament: "/tournaments/not-an-id" }),
    matchNotFound,
  ],
  [
    "a draw is rejected with a message",
    () => saveResult(request, 11, 11),
    { status: 400, includes: "Wynik nie może być równy" },
  ],
  ["a score of 1000 is rejected", () => saveResult(request, 1000, 7), { status: 400, includes: "score-invalid" }],
  ["a negative score is rejected", () => saveResult(request, 11, -1), { status: 400, includes: "score-invalid" }],
  ["a fraction is rejected", () => saveResult(request, 1.5, 0), { status: 400, includes: "score-invalid" }],
  ["a score sent as text is rejected", () => saveResult(request, "11", 7), { status: 400, includes: "score-invalid" }],
  ["a missing score is rejected", () => saveResult(request, 11), { status: 400, includes: "score-invalid" }],
  [
    "owner saves a result and gets all matches, so nothing was saved before",
    async () => {
      const response = await saveResult(request, 11, 7);
      if (response.status === 200) firstMatch = JSON.parse(response.body).matches[0];
      return showResults(response);
    },
    { status: 200, body: () => FIRST_RESULT },
  ],
  [
    "owner's page shows the result, the winner first in the standings and the next match",
    () => showProgress(request(startedPath)),
    progressAfterFirstResult,
  ],
  ["another device shows the same", () => showProgress(otherDevice(startedPath)), progressAfterFirstResult],
  [
    "second account still gets the same 404, without the result",
    () => otherAccount(startedPath),
    { status: 404, body: () => foreignBody },
  ],
  [
    "saving the same result again succeeds, e.g. after a lost answer",
    () => showResults(saveResult(request, 11, 7)),
    { status: 200, body: () => FIRST_RESULT },
  ],
  [
    "another device cannot replace the result and learns which one is saved",
    () => saveResult(otherDevice, 11, 9),
    { status: 409, includes: "Ten mecz ma już wynik 11 : 7. Nie zapisano 11 : 9." },
  ],
  [
    "the refusal comes with the current results",
    () => showResults(saveResult(otherDevice, 7, 11)),
    { status: 409, body: () => FIRST_RESULT },
  ],
  ["second account learns nothing about a played match", () => saveResult(otherAccount, 11, 7), matchNotFound],
  [
    "standings change with the first result",
    async () => {
      const response = await showStandings(request(startedPath));
      standingsWithFirstResult = response.body;
      return response;
    },
    { status: 200, includes: "11 : 7 +4" },
  ],
  // Corrections and clearing. After all the refusals the result has to be still 11 : 7.
  ["second account cannot correct a result", () => correctResult(otherAccount, [11, 7], 7, 11), matchNotFound],
  ["second account cannot clear a result", () => clearResult(otherAccount, [11, 7]), matchNotFound],
  ["anonymous user cannot correct a result", () => correctResult(anonymous, [11, 7], 7, 11), { status: 401 }],
  ["anonymous user cannot clear a result", () => clearResult(anonymous, [11, 7]), { status: 401 }],
  ...[
    ["a missing match", { id: MISSING_ID }],
    ["a malformed match address", { id: "not-an-id" }],
    ["a malformed tournament address", { tournament: "/tournaments/not-an-id" }],
  ].flatMap(([label, target]) => [
    [`correction at ${label} looks the same`, () => correctResult(request, [11, 7], 7, 11, target), matchNotFound],
    [`clearing at ${label} looks the same`, () => clearResult(request, [11, 7], target), matchNotFound],
  ]),
  [
    "result cannot be corrected through another tournament",
    () => correctResult(request, [11, 7], 7, 11, { tournament: tournamentPath }),
    matchNotFound,
  ],
  [
    "result cannot be cleared through another tournament",
    () => clearResult(request, [11, 7], { tournament: tournamentPath }),
    matchNotFound,
  ],
  [
    "a correction to a draw is rejected with a message",
    () => correctResult(request, [11, 7], 9, 9),
    { status: 400, includes: "Wynik nie może być równy" },
  ],
  [
    "a correction to 1000 is rejected",
    () => correctResult(request, [11, 7], 1000, 7),
    { status: 400, includes: "score-invalid" },
  ],
  [
    "a correction without the expected result is rejected",
    () =>
      request(`/api${startedPath}/matches/${matchIds[0]}/result`, {
        method: "PUT",
        json: { firstScore: 7, secondScore: 11 },
      }),
    { status: 400, includes: "score-invalid" },
  ],
  [
    "clearing without the expected result is rejected",
    () => request(`/api${startedPath}/matches/${matchIds[0]}/result`, { method: "DELETE", json: {} }),
    { status: 400, includes: "score-invalid" },
  ],
  [
    "a correction with an impossible expected result is rejected",
    () => correctResult(request, [9, 9], 7, 11),
    { status: 400, includes: "score-invalid" },
  ],
  [
    "clearing without a JSON object is rejected",
    () => request(`/api${startedPath}/matches/${matchIds[0]}/result`, { method: "DELETE" }),
    { status: 400, includes: "score-invalid" },
  ],
  [
    "a correction of an outdated result is refused and names the current one",
    () => correctResult(otherDevice, [11, 9], 7, 11),
    { status: 409, includes: "Ten mecz ma teraz wynik 11 : 7. Nie zapisano 7 : 11." },
  ],
  [
    "clearing an outdated result is refused and names the current one",
    () => clearResult(otherDevice, [11, 9]),
    { status: 409, includes: "Ten mecz ma teraz wynik 11 : 7. Nie wyczyszczono go." },
  ],
  [
    "the refused change comes with the current results",
    () => showResults(clearResult(otherDevice, [11, 9])),
    { status: 409, body: () => FIRST_RESULT },
  ],
  [
    "refused changes leave the owner's page as it was",
    () => showProgress(request(startedPath)),
    progressAfterFirstResult,
  ],
  [
    "owner corrects the result",
    () => showResults(correctResult(request, [11, 7], 7, 11)),
    { status: 200, body: () => `7:11${" -".repeat(9)}` },
  ],
  [
    "the same correction again succeeds, e.g. after a lost answer",
    () => showResults(correctResult(request, [11, 7], 7, 11)),
    { status: 200, body: () => `7:11${" -".repeat(9)}` },
  ],
  ...[
    ["owner's page", () => request],
    ["another device", () => otherDevice],
  ].map(([label, session]) => [
    `after the correction ${label} shows the other player first`,
    () => showProgress(session()(startedPath)),
    {
      status: 200,
      body: () => {
        const { firstId, secondId } = firstMatch ?? {};
        return `1 ${nameOf(secondId)} 1 1 1 0 11 : 7 +4 | ${nameOf(firstId)} 7 : 11 ${nameOf(secondId)} Popraw | 2`;
      },
    },
  ]),
  [
    "owner clears the result",
    () => showResults(clearResult(request, [7, 11])),
    { status: 200, body: () => `-${" -".repeat(9)}` },
  ],
  [
    "clearing again succeeds, e.g. after a lost answer",
    () => showResults(clearResult(request, [7, 11])),
    { status: 200, body: () => `-${" -".repeat(9)}` },
  ],
  [
    "a correction of a cleared result is refused",
    () => correctResult(otherDevice, [7, 11], 11, 9),
    { status: 409, includes: "Ten mecz nie ma już wyniku. Nie zapisano 11 : 9." },
  ],
  [
    "after clearing the standings are exactly as before the first result",
    () => showStandings(request(startedPath)),
    { status: 200, body: () => standingsWithoutResults },
  ],
  [
    "the cleared match is the next one again",
    async () => {
      const { status, location, body } = await showProgress(otherDevice(startedPath));
      return { status, location, body: body.split(" | ").at(-1) };
    },
    { status: 200, body: () => "1" },
  ],
  [
    "a cleared match takes a new first result",
    () => showResults(saveResult(request, 11, 7)),
    { status: 200, body: () => FIRST_RESULT },
  ],
  [
    "after all changes the standings are exactly as after the first result alone",
    () => showStandings(request(startedPath)),
    { status: 200, body: () => standingsWithFirstResult },
  ],
  [
    "matches can be played out of order",
    () => showResults(saveResult(request, 0, 1, { id: matchIds[9] })),
    { status: 200, body: () => `11:7${" -".repeat(8)} 0:1` },
  ],
  // Everything about deleting; the first tournament stays, because the last step looks for it.
  ["second account cannot delete the tournament", () => deleteTournament(otherAccount, tournamentPath), notFound],
  [
    "second account cannot delete the started tournament, even with its name",
    () => deleteTournament(otherAccount, startedPath, { name: startedNameRetyped }),
    notFound,
  ],
  [
    "deleting a missing tournament looks the same",
    () => deleteTournament(request, `/tournaments/${MISSING_ID}`),
    notFound,
  ],
  [
    "deleting a tournament at a malformed address looks the same",
    () => deleteTournament(request, "/tournaments/not-an-id"),
    notFound,
  ],
  ["anonymous user cannot delete the tournament", () => deleteTournament(anonymous, startedPath), { status: 401 }],
  ...[
    ["no name", {}],
    ["a blank name", { name: "  " }],
    ["another name", { name: "Inny turniej" }],
    ["a name that the database cannot store", { name: "Start\u0000" }],
    ["a name with broken Unicode", { name: "Start\ud800" }],
  ].map(([label, json]) => [
    `started tournament is not deleted with ${label}`,
    () => deleteTournament(request, startedPath, json),
    { status: 409, includes: "name-mismatch" },
  ]),
  [
    "deletion with a name that is not text is rejected",
    () => deleteTournament(request, startedPath, { name: 1 }),
    { status: 400, includes: "invalid-request" },
  ],
  [
    "deletion without a JSON object is rejected",
    () => request(`/api${startedPath}`, { method: "DELETE" }),
    { status: 400, includes: "invalid-request" },
  ],
  [
    "refused deletions leave the tournament with its schedule",
    () => request(startedPath),
    { status: 200, includes: "Mecze: 10" },
  ],
  [
    "owner deletes the started tournament with its name as the page shows it",
    () => deleteTournament(request, startedPath, { name: startedNameRetyped }),
    { status: 204 },
  ],
  [
    "deleted started tournament looks like a missing one",
    () => request(startedPath),
    { status: 404, includes: NOT_FOUND },
  ],
  ["deleting the tournament again looks the same", () => deleteTournament(request, startedPath), notFound],
  [
    "owner deletes a tournament before the start without its name",
    async () => {
      unstartedPath = (await post(request, "/api/tournaments", { name: `Usuwany ${runId}` })).location;
      await add(request, "Ala", unstartedPath);
      return deleteTournament(request, unstartedPath);
    },
    { status: 204 },
  ],
  ["deleted tournament looks like a missing one", () => request(unstartedPath), { status: 404, includes: NOT_FOUND }],
  [
    "list confirms the deletion",
    () => request("/dashboard?notice=tournament-deleted"),
    { status: 200, includes: "Turniej został usunięty." },
  ],
  [
    "list never shows text from the address",
    () => request(`/dashboard?notice=${INJECTED_TEXT}`),
    { status: 200, excludes: INJECTED_TEXT },
  ],
  ["signout clears session", () => post(request, "/api/auth/signout"), { status: 302, location: "/" }],
  ["dashboard redirects after signout", () => request("/dashboard"), { status: 302, location: "/auth/signin" }],
  [
    "same browser: wrong password after signout",
    () => post(request, "/api/auth/signin", { email, password: "wrong" }),
    { status: 302, location: "/auth/signin?error=invalid-credentials" },
  ],
  [
    "same browser: signing in again after signout",
    () => post(request, "/api/auth/signin", { email, password }),
    { status: 302, location: "/dashboard" },
  ],
  ["same browser: tournament is still there", () => request("/dashboard"), { status: 200, includes: tournamentName }],
];

let failed = 0;
for (const [name, run, expected] of steps) {
  const actual = await run();
  const ok =
    actual.status === expected.status &&
    (expected.location === undefined || actual.location.startsWith(expected.location)) &&
    (expected.cacheControl === undefined || actual.cacheControl === expected.cacheControl) &&
    (expected.includes === undefined || actual.body.includes(expected.includes)) &&
    (expected.excludes === undefined || !actual.body.includes(expected.excludes)) &&
    (expected.body === undefined || actual.body === expected.body());
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${actual.status} ${actual.location}`);
  if (!ok) {
    failed++;
    console.log(
      `      expected ${expected.status} ${expected.location ?? ""}${expected.includes ? `, page with "${expected.includes}"` : ""}${expected.excludes ? `, page without "${expected.excludes}"` : ""}${expected.body ? ", identical page" : ""}${expected.cacheControl ? `, Cache-Control: ${expected.cacheControl}` : ""}`,
    );
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
