import type { APIRoute } from "astro";
import { errorResponse, readParticipantName, removeParticipant, renameParticipant } from "@/lib/services/participants";

export const prerender = false;

export const PATCH: APIRoute = async ({ locals, params, request }) => {
  const { supabase, user } = locals;
  if (!supabase || !user) return errorResponse("unauthorized");

  const body = await readParticipantName(request);
  if ("error" in body) return errorResponse(body.error);

  try {
    const result = await renameParticipant(supabase, params.id, params.participantId, body.name);
    return "error" in result ? errorResponse(result.error) : Response.json(result.participant);
  } catch {
    return errorResponse("save-failed");
  }
};

export const DELETE: APIRoute = async ({ locals, params }) => {
  const { supabase, user } = locals;
  if (!supabase || !user) return errorResponse("unauthorized");

  try {
    const removed = await removeParticipant(supabase, params.id, params.participantId);
    return removed ? new Response(null, { status: 204 }) : errorResponse("not-found");
  } catch {
    return errorResponse("save-failed");
  }
};
