import type { APIContext, APIRoute } from "astro";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  clearResult,
  correctResult,
  readCorrection,
  readExpected,
  readResult,
  resultErrorResponse,
  saveResult,
  type Outcome,
  type ResultError,
} from "@/lib/services/results";

export const prerender = false;

/** All changes of a result differ only in what they read from the request and what they do with it. */
async function respond<T extends object>(
  { locals, params, request }: APIContext,
  read: (request: Request) => Promise<T | { error: ResultError }>,
  change: (
    supabase: SupabaseClient,
    tournamentId: string | undefined,
    matchId: string | undefined,
    body: T,
  ) => Promise<Outcome>,
): Promise<Response> {
  const { supabase, user } = locals;
  if (!supabase || !user) return resultErrorResponse("unauthorized");

  const body = await read(request);
  if ("error" in body) return resultErrorResponse(body.error);

  try {
    const result = await change(supabase, params.id, params.matchId, body);
    return "error" in result ? resultErrorResponse(result.error, result.conflict) : Response.json(result);
  } catch {
    return resultErrorResponse("save-failed");
  }
}

/** The first result of a match. */
export const POST: APIRoute = (context) => respond(context, readResult, saveResult);

export const PUT: APIRoute = (context) => respond(context, readCorrection, correctResult);

export const DELETE: APIRoute = (context) => respond(context, readExpected, clearResult);
