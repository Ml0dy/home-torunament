import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "astro/zod";
import type { ParticipantError } from "@/lib/services/participants";
import type { Tournament } from "@/types";

// None of these queries filter by owner on purpose: row level security in Postgres is what isolates accounts.

export const TOURNAMENT_NAME_MAX_LENGTH = 80;

const TOURNAMENT_COLUMNS = "id, name, createdAt:created_at, startedAt:started_at";

const nameSchema = z.string().trim().min(1).max(TOURNAMENT_NAME_MAX_LENGTH);
const idSchema = z.guid();
const deletionSchema = z.object({ name: z.string().optional() });

export type TournamentFormError = "name-empty" | "name-too-long" | "save-failed";

const FORM_ERROR_MESSAGES: Record<TournamentFormError, string> = {
  "name-empty": "Podaj nazwę turnieju.",
  "name-too-long": `Nazwa może mieć najwyżej ${TOURNAMENT_NAME_MAX_LENGTH} znaków.`,
  "save-failed": "Nie udało się zapisać turnieju. Spróbuj ponownie.",
};

/** Returns null for codes the app never produces, so text from the URL is never shown. */
export function getFormErrorMessage(code: string | null) {
  return code !== null && Object.hasOwn(FORM_ERROR_MESSAGES, code)
    ? FORM_ERROR_MESSAGES[code as TournamentFormError]
    : null;
}

const NOTICES: Partial<Record<string, string>> = { "tournament-deleted": "Turniej został usunięty." };

/** What has just happened on another page. As above, text from the URL is never shown. */
export function getNoticeMessage(code: string | null) {
  return code !== null && Object.hasOwn(NOTICES, code) ? (NOTICES[code] ?? null) : null;
}

export function parseTournamentName(value: unknown): { name: string } | { error: TournamentFormError } {
  const result = nameSchema.safeParse(value);
  if (result.success) return { name: result.data };
  return { error: result.error.issues.some((issue) => issue.code === "too_big") ? "name-too-long" : "name-empty" };
}

function fail(action: string, error: PostgrestError): never {
  // eslint-disable-next-line no-console -- the platform logs are the only place where database errors are visible
  console.error(`Tournaments: ${action} failed`, error.code, error.message);
  throw new Error(`Tournaments: ${action} failed`);
}

export async function createTournament(supabase: SupabaseClient, name: string): Promise<Pick<Tournament, "id">> {
  const { data, error } = await supabase
    .from("tournaments")
    .insert({ name })
    .select("id")
    .single()
    .overrideTypes<Pick<Tournament, "id">, { merge: false }>();
  if (error) fail("create", error);
  return data;
}

/** Newest first. */
export async function listTournaments(supabase: SupabaseClient): Promise<Tournament[]> {
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .order("created_at", { ascending: false })
    .overrideTypes<Tournament[], { merge: false }>();
  if (error) fail("list", error);
  return data;
}

/** Returns null when the tournament does not exist, belongs to someone else or the id is malformed. */
export async function findTournament(supabase: SupabaseClient, id: string | undefined): Promise<Tournament | null> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return null;

  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("id", parsedId.data)
    .maybeSingle()
    .overrideTypes<Tournament, { merge: false }>();
  if (error) fail("find", error);
  return data;
}

/** Reads the name typed to confirm a deletion; before the start there is none. */
export async function readConfirmedName(request: Request): Promise<{ name?: string } | { error: ParticipantError }> {
  const body: unknown = await request.json().catch(() => null);
  const result = deletionSchema.safeParse(body);
  return result.success ? result.data : { error: "invalid-request" };
}

const DELETION_ERRORS: Partial<Record<string, ParticipantError>> = {
  tournament_not_found: "not-found",
  tournament_name_mismatch: "name-mismatch",
};

/**
 * Deletes the tournament with its participants and matches. The database compares the name, and only after the start.
 * Returns null on success.
 */
export async function deleteTournament(
  supabase: SupabaseClient,
  id: string | undefined,
  name: string | undefined,
): Promise<ParticipantError | null> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return "not-found";

  // The database cannot even read some characters; no tournament has such a name, so it counts as none.
  const isReadable = name?.isWellFormed() && !name.includes("\0");
  const { error } = await supabase.rpc("delete_tournament", {
    p_tournament_id: parsedId.data,
    p_name: isReadable ? name : null,
  });
  if (!error) return null;
  return DELETION_ERRORS[error.message] ?? fail("delete", error);
}
