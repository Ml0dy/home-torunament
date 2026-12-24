import type { APIRoute } from "astro";
import { readParticipantIds, startTournament } from "@/lib/services/matches";
import { errorResponse } from "@/lib/services/participants";

export const prerender = false;

export const POST: APIRoute = async ({ locals, params, request }) => {
  const { supabase, user } = locals;
  if (!supabase || !user) return errorResponse("unauthorized");

  const body = await readParticipantIds(request);
  if ("error" in body) return errorResponse(body.error);

  try {
    const error = await startTournament(supabase, params.id, body.participantIds);
    return error ? errorResponse(error) : new Response(null, { status: 204 });
  } catch {
    return errorResponse("save-failed");
  }
};
