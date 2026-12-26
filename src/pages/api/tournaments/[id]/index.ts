import type { APIRoute } from "astro";
import { errorResponse } from "@/lib/services/participants";
import { deleteTournament, readConfirmedName } from "@/lib/services/tournaments";

export const prerender = false;

export const DELETE: APIRoute = async ({ locals, params, request }) => {
  const { supabase, user } = locals;
  if (!supabase || !user) return errorResponse("unauthorized");

  const body = await readConfirmedName(request);
  if ("error" in body) return errorResponse(body.error);

  try {
    const error = await deleteTournament(supabase, params.id, body.name);
    return error ? errorResponse(error) : new Response(null, { status: 204 });
  } catch {
    return errorResponse("save-failed");
  }
};
