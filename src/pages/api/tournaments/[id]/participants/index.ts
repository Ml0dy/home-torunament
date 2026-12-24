import type { APIRoute } from "astro";
import { addParticipant, errorResponse, readParticipantName } from "@/lib/services/participants";

export const prerender = false;

export const POST: APIRoute = async ({ locals, params, request }) => {
  const { supabase, user } = locals;
  if (!supabase || !user) return errorResponse("unauthorized");

  const body = await readParticipantName(request);
  if ("error" in body) return errorResponse(body.error);

  try {
    const result = await addParticipant(supabase, params.id, body.name);
    return "error" in result ? errorResponse(result.error) : Response.json(result.participant, { status: 201 });
  } catch {
    return errorResponse("save-failed");
  }
};
