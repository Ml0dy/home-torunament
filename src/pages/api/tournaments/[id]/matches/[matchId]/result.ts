import type { APIRoute } from "astro";
import { readResult, resultErrorResponse, saveResult } from "@/lib/services/results";

export const prerender = false;

export const POST: APIRoute = async ({ locals, params, request }) => {
  const { supabase, user } = locals;
  if (!supabase || !user) return resultErrorResponse("unauthorized");

  const body = await readResult(request);
  if ("error" in body) return resultErrorResponse(body.error);

  try {
    const result = await saveResult(supabase, params.id, params.matchId, body);
    return "error" in result ? resultErrorResponse(result.error, result.conflict) : Response.json(result);
  } catch {
    return resultErrorResponse("save-failed");
  }
};
