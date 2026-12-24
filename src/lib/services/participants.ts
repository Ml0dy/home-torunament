import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "astro/zod";
import type { Participant } from "@/types";

// As in tournaments.ts, queries never filter by owner: row level security isolates accounts.
// The database also enforces the limit and unique names; this module turns its errors into messages.

export const PARTICIPANT_NAME_MAX_LENGTH = 30;
export const PARTICIPANTS_MIN = 3;
export const PARTICIPANTS_MAX = 16;

const PARTICIPANT_COLUMNS = "id, name";

const idSchema = z.guid();
// Two spellings of "Ż" (one character or two) must count as the same name, hence NFC.
const bodySchema = z.object({
  name: z.string().normalize("NFC").trim().min(1).max(PARTICIPANT_NAME_MAX_LENGTH),
});

// One error for missing, foreign and malformed ids, so the API never reveals that someone else's tournament exists.
const ERRORS = {
  "invalid-request": { status: 400, message: "Nieprawidłowe żądanie." },
  "name-empty": { status: 400, message: "Podaj imię uczestnika." },
  "name-too-long": { status: 400, message: `Imię może mieć najwyżej ${PARTICIPANT_NAME_MAX_LENGTH} znaków.` },
  unauthorized: { status: 401, message: "Sesja wygasła. Zaloguj się ponownie." },
  "not-found": { status: 404, message: "Nie znaleziono turnieju lub uczestnika." },
  duplicate: { status: 409, message: "To imię jest już w składzie. Dodaj np. inicjał nazwiska." },
  "limit-reached": { status: 409, message: `Skład jest pełny: najwyżej ${PARTICIPANTS_MAX} uczestników.` },
  "save-failed": { status: 500, message: "Nie udało się zapisać zmiany. Spróbuj ponownie." },
} as const;

export type ParticipantError = keyof typeof ERRORS;

export function errorResponse(error: ParticipantError): Response {
  const { status, message } = ERRORS[error];
  return Response.json({ error, message }, { status });
}

export async function readParticipantName(request: Request): Promise<{ name: string } | { error: ParticipantError }> {
  const body: unknown = await request.json().catch(() => null);
  const result = bodySchema.safeParse(body);
  if (result.success) return { name: result.data.name };

  const codes = result.error.issues.map((issue) => issue.code);
  if (codes.includes("too_big")) return { error: "name-too-long" };
  if (codes.includes("too_small")) return { error: "name-empty" };
  return { error: "invalid-request" };
}

/** Logs only the code and the message: `details` would contain the participant's name. */
function fail(action: string, error: PostgrestError): never {
  // eslint-disable-next-line no-console -- the platform logs are the only place where database errors are visible
  console.error(`Participants: ${action} failed`, error.code, error.message);
  throw new Error(`Participants: ${action} failed`);
}

function toParticipantError(action: string, error: PostgrestError): ParticipantError {
  if (error.code === "23505") return "duplicate";
  if (error.message === "participants_limit_reached") return "limit-reached";
  // The insert policy rejected someone else's or a missing tournament. A missing grant has the same code, but is a bug.
  if (error.code === "42501" && error.message.includes("row-level security policy")) return "not-found";
  return fail(action, error);
}

/** In the order of adding. */
export async function listParticipants(supabase: SupabaseClient, tournamentId: string): Promise<Participant[]> {
  const { data, error } = await supabase
    .from("participants")
    .select(PARTICIPANT_COLUMNS)
    .eq("tournament_id", tournamentId)
    .order("created_at")
    .order("id")
    .overrideTypes<Participant[], { merge: false }>();
  if (error) fail("list", error);
  return data;
}

export async function addParticipant(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  name: string,
): Promise<{ participant: Participant } | { error: ParticipantError }> {
  const parsedId = idSchema.safeParse(tournamentId);
  if (!parsedId.success) return { error: "not-found" };

  const { data, error } = await supabase
    .from("participants")
    .insert({ tournament_id: parsedId.data, name })
    .select(PARTICIPANT_COLUMNS)
    .single()
    .overrideTypes<Participant, { merge: false }>();
  if (error) return { error: toParticipantError("add", error) };
  return { participant: data };
}

export async function renameParticipant(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  participantId: string | undefined,
  name: string,
): Promise<{ participant: Participant } | { error: ParticipantError }> {
  const ids = z.tuple([idSchema, idSchema]).safeParse([tournamentId, participantId]);
  if (!ids.success) return { error: "not-found" };

  const { data, error } = await supabase
    .from("participants")
    .update({ name })
    .eq("tournament_id", ids.data[0])
    .eq("id", ids.data[1])
    .select(PARTICIPANT_COLUMNS)
    .maybeSingle()
    .overrideTypes<Participant, { merge: false }>();
  if (error) return { error: toParticipantError("rename", error) };
  return data ? { participant: data } : { error: "not-found" };
}

/** Returns false when there is no such participant in the signed-in organizer's tournament. */
export async function removeParticipant(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  participantId: string | undefined,
): Promise<boolean> {
  const ids = z.tuple([idSchema, idSchema]).safeParse([tournamentId, participantId]);
  if (!ids.success) return false;

  const { data, error } = await supabase
    .from("participants")
    .delete()
    .eq("tournament_id", ids.data[0])
    .eq("id", ids.data[1])
    .select("id");
  if (error) fail("remove", error);
  return data.length > 0;
}
