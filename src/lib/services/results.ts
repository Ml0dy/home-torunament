import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "astro/zod";
import { checkResult, RESULT_RULE_MESSAGES } from "@/lib/result-rules";
import { listMatches } from "@/lib/services/matches";
import type { Match } from "@/types";

// As in tournaments.ts, queries never filter by owner: row level security isolates accounts.
// The database also enforces the result rules and lets clients change nothing in a match but its result.

const idSchema = z.guid();
const bodySchema = z.object({ firstScore: z.number(), secondScore: z.number() });

const expectedSchema = z.object({
  // Only a result that can be in the database, so a wrong one is never reported as changed by another device.
  expected: bodySchema.refine(({ firstScore, secondScore }) => checkResult(firstScore, secondScore) === null),
});

type Result = z.infer<typeof bodySchema>;

/** `expected` is the result that the organizer saw when starting the change. */
type Correction = Result & { expected: Result };

// One error for missing, foreign and malformed ids, so the API never reveals that someone else's match exists.
const ERRORS = {
  "score-invalid": { status: 400, message: RESULT_RULE_MESSAGES["score-invalid"] },
  "score-draw": { status: 400, message: RESULT_RULE_MESSAGES["score-draw"] },
  unauthorized: { status: 401, message: "Sesja wygasła. Zaloguj się ponownie." },
  "not-found": { status: 404, message: "Nie znaleziono meczu." },
  "result-exists": { status: 409, message: "Ten mecz ma już inny wynik." },
  "result-changed": { status: 409, message: "Wynik tego meczu zmienił się w międzyczasie." },
  "save-failed": { status: 500, message: "Nie udało się zapisać zmiany. Spróbuj ponownie." },
} as const;

export type ResultError = keyof typeof ERRORS;

/** What the organizer needs to see when the match has another result than expected. */
interface Conflict {
  message: string;
  matches: Match[];
}

export function resultErrorResponse(error: ResultError, conflict?: Conflict): Response {
  const { status, message } = ERRORS[error];
  return Response.json({ error, message, ...conflict }, { status });
}

/** Logs neither names nor results. */
function fail(action: string, error: PostgrestError): never {
  // eslint-disable-next-line no-console -- the platform logs are the only place where database errors are visible
  console.error(`Results: ${action} failed`, error.code, error.message);
  throw new Error(`Results: ${action} failed`);
}

export async function readResult(request: Request): Promise<Result | { error: ResultError }> {
  const body: unknown = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return { error: "score-invalid" };
  const error = checkResult(parsed.data.firstScore, parsed.data.secondScore);
  return error ? { error } : parsed.data;
}

/** Reads the result that the organizer wants to clear. */
export async function readExpected(request: Request): Promise<{ expected: Result } | { error: ResultError }> {
  const body: unknown = await request.json().catch(() => null);
  const parsed = expectedSchema.safeParse(body);
  return parsed.success ? parsed.data : { error: "score-invalid" };
}

export async function readCorrection(request: Request): Promise<Correction | { error: ResultError }> {
  const wanted = await readResult(request.clone());
  if ("error" in wanted) return wanted;
  const seen = await readExpected(request);
  return "error" in seen ? seen : { ...wanted, ...seen };
}

export type Outcome = { matches: Match[] } | { error: ResultError; conflict?: Conflict };

/**
 * Saves the first result of a match and returns all matches as they are in the database now. Another result is never
 * replaced. The same one counts as saved: the organizer repeats it when the previous answer was lost.
 */
export async function saveResult(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  matchId: string | undefined,
  { firstScore, secondScore }: Result,
): Promise<Outcome> {
  const ids = z.tuple([idSchema, idSchema]).safeParse([tournamentId, matchId]);
  if (!ids.success) return { error: "not-found" };
  const [parsedTournamentId, parsedMatchId] = ids.data;

  // The condition is a part of the update, so of two simultaneous saves only one can succeed.
  const { data: saved, error } = await supabase
    .from("matches")
    .update({ first_score: firstScore, second_score: secondScore })
    .eq("tournament_id", parsedTournamentId)
    .eq("id", parsedMatchId)
    .is("first_score", null)
    .select("id");
  if (error) fail("save", error);

  const matches = await listMatches(supabase, parsedTournamentId);
  const match = matches.find(({ id }) => id === parsedMatchId);
  // Also when the tournament was deleted right after the save.
  if (!match) return { error: "not-found" };
  if (saved.length > 0) return { matches };
  if (match.firstScore === firstScore && match.secondScore === secondScore) return { matches };
  // Another device cleared the result that was in the way, so repeating the save can succeed.
  if (match.firstScore === null) return { error: "save-failed" };
  const message = `Ten mecz ma już wynik ${match.firstScore} : ${match.secondScore}. Nie zapisano ${firstScore} : ${secondScore}.`;
  return { error: "result-exists", conflict: { message, matches } };
}

/**
 * Changes a match only while it has the result that the organizer saw. A match that is already as wanted counts as
 * changed: the organizer repeats the change when the previous answer was lost.
 */
async function changeResult(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  matchId: string | undefined,
  expected: Result,
  wanted: Result | null,
): Promise<Outcome> {
  const ids = z.tuple([idSchema, idSchema]).safeParse([tournamentId, matchId]);
  if (!ids.success) return { error: "not-found" };
  const [parsedTournamentId, parsedMatchId] = ids.data;
  const firstScore = wanted?.firstScore ?? null;
  const secondScore = wanted?.secondScore ?? null;

  // The condition is a part of the update, so of two simultaneous changes only one can succeed.
  const { data: changed, error } = await supabase
    .from("matches")
    .update({ first_score: firstScore, second_score: secondScore })
    .eq("tournament_id", parsedTournamentId)
    .eq("id", parsedMatchId)
    .eq("first_score", expected.firstScore)
    .eq("second_score", expected.secondScore)
    .select("id");
  if (error) fail("change", error);

  const matches = await listMatches(supabase, parsedTournamentId);
  const match = matches.find(({ id }) => id === parsedMatchId);
  if (!match) return { error: "not-found" };
  if (changed.length > 0) return { matches };
  if (match.firstScore === firstScore && match.secondScore === secondScore) return { matches };

  // The expected result came back after the update had missed it, so repeating the change can succeed.
  if (match.firstScore === expected.firstScore && match.secondScore === expected.secondScore) {
    return { error: "save-failed" };
  }

  const state =
    match.firstScore === null
      ? "Ten mecz nie ma już wyniku."
      : `Ten mecz ma teraz wynik ${match.firstScore} : ${match.secondScore}.`;
  const refusal = wanted ? `Nie zapisano ${firstScore} : ${secondScore}.` : "Nie wyczyszczono go.";
  return { error: "result-changed", conflict: { message: `${state} ${refusal}`, matches } };
}

export function correctResult(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  matchId: string | undefined,
  { expected, ...wanted }: Correction,
): Promise<Outcome> {
  return changeResult(supabase, tournamentId, matchId, expected, wanted);
}

/** The match becomes unplayed again. */
export function clearResult(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  matchId: string | undefined,
  { expected }: { expected: Result },
): Promise<Outcome> {
  return changeResult(supabase, tournamentId, matchId, expected, null);
}
