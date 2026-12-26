import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "astro/zod";
import { checkResult, RESULT_RULE_MESSAGES } from "@/lib/result-rules";
import { listMatches } from "@/lib/services/matches";
import type { Match } from "@/types";

// As in tournaments.ts, queries never filter by owner: row level security isolates accounts.
// The database also enforces the result rules and lets clients change nothing in a match but its result.

const idSchema = z.guid();
const bodySchema = z.object({ firstScore: z.number(), secondScore: z.number() });

type Result = z.infer<typeof bodySchema>;

// One error for missing, foreign and malformed ids, so the API never reveals that someone else's match exists.
const ERRORS = {
  "score-invalid": { status: 400, message: RESULT_RULE_MESSAGES["score-invalid"] },
  "score-draw": { status: 400, message: RESULT_RULE_MESSAGES["score-draw"] },
  unauthorized: { status: 401, message: "Sesja wygasła. Zaloguj się ponownie." },
  "not-found": { status: 404, message: "Nie znaleziono meczu." },
  "result-exists": { status: 409, message: "Ten mecz ma już inny wynik." },
  "save-failed": { status: 500, message: "Nie udało się zapisać wyniku. Spróbuj ponownie." },
} as const;

export type ResultError = keyof typeof ERRORS;

/** What the organizer needs to see when the match already has another result. */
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

/**
 * Saves the first result of a match and returns all matches as they are in the database now. Another result is never
 * replaced. The same one counts as saved: the organizer repeats it when the previous answer was lost.
 */
export async function saveResult(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  matchId: string | undefined,
  { firstScore, secondScore }: Result,
): Promise<{ matches: Match[] } | { error: ResultError; conflict?: Conflict }> {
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
  const message = `Ten mecz ma już wynik ${match.firstScore} : ${match.secondScore}. Nie zapisano ${firstScore} : ${secondScore}.`;
  return { error: "result-exists", conflict: { message, matches } };
}
