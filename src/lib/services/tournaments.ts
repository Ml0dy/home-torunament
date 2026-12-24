import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "astro/zod";
import type { Tournament } from "@/types";

// None of these queries filter by owner on purpose: row level security in Postgres is what isolates accounts.

export const TOURNAMENT_NAME_MAX_LENGTH = 80;

const TOURNAMENT_COLUMNS = "id, name, createdAt:created_at, startedAt:started_at";

const nameSchema = z.string().trim().min(1).max(TOURNAMENT_NAME_MAX_LENGTH);
const idSchema = z.guid();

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
