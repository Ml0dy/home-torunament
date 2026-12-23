import type { APIRoute } from "astro";
import { createTournament, parseTournamentName, type TournamentFormError } from "@/lib/services/tournaments";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const { supabase, user } = context.locals;
  if (!supabase || !user) {
    return context.redirect("/auth/signin");
  }

  const backToForm = (error: TournamentFormError) => context.redirect(`/dashboard?error=${error}`);

  const form = await context.request.formData();
  const parsed = parseTournamentName(form.get("name"));
  if ("error" in parsed) {
    return backToForm(parsed.error);
  }

  try {
    const { id } = await createTournament(supabase, parsed.name);
    return context.redirect(`/tournaments/${id}`);
  } catch {
    return backToForm("save-failed");
  }
};
