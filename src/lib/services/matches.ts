import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "astro/zod";
import { PARTICIPANTS_MAX, PARTICIPANTS_MIN } from "@/lib/participant-rules";
import type { ParticipantError } from "@/lib/services/participants";
import { drawSchedule } from "@/lib/services/schedule";
import type { Match } from "@/types";

// As in tournaments.ts, queries never filter by owner: row level security isolates accounts.
// Matches are created only by the database function start_tournament, which checks the owner, the roster and the schedule.
// Their results are saved in results.ts.

const MATCH_COLUMNS =
  "id, round, position, firstId:first_participant_id, secondId:second_participant_id, firstScore:first_score, secondScore:second_score";

const idSchema = z.guid();
const bodySchema = z.object({
  participantIds: z
    .array(idSchema)
    .max(PARTICIPANTS_MAX)
    .refine((ids) => new Set(ids).size === ids.length),
});

const DATABASE_ERRORS: Partial<Record<string, ParticipantError>> = {
  tournament_not_found: "not-found",
  tournament_already_started: "tournament-started",
  participants_too_few: "too-few",
  roster_changed: "roster-changed",
};

function fail(action: string, error: PostgrestError): never {
  // eslint-disable-next-line no-console -- the platform logs are the only place where database errors are visible
  console.error(`Matches: ${action} failed`, error.code, error.message);
  throw new Error(`Matches: ${action} failed`);
}

/** Reads the roster that the organizer saw when starting the tournament. */
export async function readParticipantIds(
  request: Request,
): Promise<{ participantIds: string[] } | { error: ParticipantError }> {
  const body: unknown = await request.json().catch(() => null);
  const result = bodySchema.safeParse(body);
  if (!result.success) return { error: "invalid-request" };
  if (result.data.participantIds.length < PARTICIPANTS_MIN) return { error: "too-few" };
  return result.data;
}

/** Draws and saves the schedule. Fails when the roster is no longer the given one. Returns null on success. */
export async function startTournament(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  participantIds: string[],
): Promise<ParticipantError | null> {
  const parsedId = idSchema.safeParse(tournamentId);
  if (!parsedId.success) return "not-found";

  const matches = drawSchedule(participantIds).flatMap((round, i) =>
    round.map(([first, second], j) => ({ round: i + 1, position: j + 1, first, second })),
  );
  const { error } = await supabase.rpc("start_tournament", { p_tournament_id: parsedId.data, p_matches: matches });
  if (!error) return null;
  return DATABASE_ERRORS[error.message] ?? fail("start", error);
}

/** In playing order. Empty before the start, and for a missing or someone else's tournament. */
export async function listMatches(supabase: SupabaseClient, tournamentId: string): Promise<Match[]> {
  const { data, error } = await supabase
    .from("matches")
    .select(MATCH_COLUMNS)
    .eq("tournament_id", tournamentId)
    .order("round")
    .order("position")
    .overrideTypes<Match[], { merge: false }>();
  if (error) fail("list", error);
  return data;
}
