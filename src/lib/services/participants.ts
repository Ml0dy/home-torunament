import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "astro/zod";
import { PARTICIPANT_NAME_MAX_LENGTH, PARTICIPANTS_MAX, PARTICIPANTS_MIN } from "@/lib/participant-rules";
import type { Participant } from "@/types";

// As in tournaments.ts, queries never filter by owner: row level security isolates accounts.
// The database also enforces the limit and unique names; this module turns its errors into messages.

const PARTICIPANT_COLUMNS = "id, name";

const idSchema = z.guid();
// Invisible characters, e.g. pasted from a chat, would make a name look blank or like a duplicate.
// U+200D stays, because it joins composite emoji.
const INVISIBLE = /[\u200B\u2060\uFEFF]/g;
// Control characters and broken Unicode; the database cannot even store some of them.
const FORBIDDEN = /[\p{Cc}\p{Cs}]/u;
// Two spellings of "Ż" (one character or two) must count as the same name, hence NFC.
const bodySchema = z.object({
  name: z
    .string()
    .overwrite((name) => name.replace(INVISIBLE, ""))
    .normalize("NFC")
    .trim()
    .min(1)
    .max(PARTICIPANT_NAME_MAX_LENGTH)
    .refine((name) => !FORBIDDEN.test(name)),
});

// One error for missing, foreign and malformed ids, so the API never reveals that someone else's tournament exists.
const ERRORS = {
  "invalid-request": { status: 400, message: "Nieprawidłowe żądanie." },
  "name-empty": { status: 400, message: "Podaj imię uczestnika." },
  "name-too-long": { status: 400, message: `Imię może mieć najwyżej ${PARTICIPANT_NAME_MAX_LENGTH} znaków.` },
  "name-invalid": { status: 400, message: "Imię zawiera niedozwolony znak. Wpisz je ręcznie." },
  unauthorized: { status: 401, message: "Sesja wygasła. Zaloguj się ponownie." },
  "not-found": { status: 404, message: "Nie znaleziono turnieju lub uczestnika." },
  duplicate: { status: 409, message: "To imię jest już w składzie. Dodaj np. inicjał nazwiska." },
  "limit-reached": { status: 409, message: `Skład jest pełny: najwyżej ${PARTICIPANTS_MAX} uczestników.` },
  "too-few": { status: 409, message: `Turniej wymaga co najmniej ${PARTICIPANTS_MIN} uczestników.` },
  "roster-changed": { status: 409, message: "Skład zmienił się w międzyczasie. Odśwież stronę." },
  "tournament-started": { status: 409, message: "Turniej już trwa, więc składu nie można zmienić." },
  "name-mismatch": { status: 409, message: "Turniej już się rozpoczął. Aby go usunąć, wpisz jego nazwę." },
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
  if (codes.includes("custom")) return { error: "name-invalid" };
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
  if (error.code === "23503") return "not-found"; // The tournament was deleted while the participant was being added.
  if (error.message === "participants_limit_reached") return "limit-reached";
  if (error.message === "tournament_already_started") return "tournament-started";
  // The insert policy rejected someone else's or a missing tournament. A missing grant has the same code, but is a bug.
  if (error.code === "42501" && error.message.includes("row-level security policy")) return "not-found";
  return fail(action, error);
}

/**
 * In the order of adding. Find the tournament with `findTournament` first: for a missing or someone else's one
 * this returns an empty list, not an error.
 */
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

/** Returns null on success. */
export async function removeParticipant(
  supabase: SupabaseClient,
  tournamentId: string | undefined,
  participantId: string | undefined,
): Promise<ParticipantError | null> {
  const ids = z.tuple([idSchema, idSchema]).safeParse([tournamentId, participantId]);
  if (!ids.success) return "not-found";

  const { data, error } = await supabase
    .from("participants")
    .delete()
    .eq("tournament_id", ids.data[0])
    .eq("id", ids.data[1])
    .select("id");
  if (error) return toParticipantError("remove", error);
  return data.length > 0 ? null : "not-found";
}
