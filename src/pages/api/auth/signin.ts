import type { APIRoute } from "astro";
import type { AuthErrorCode } from "@/lib/auth-rules";
import { parseSignIn, toAuthErrorCode } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const backToForm = (error: AuthErrorCode) => context.redirect(`/auth/signin?error=${error}`);

  const form = await context.request.formData().catch(() => null);
  if (!form) {
    return backToForm("failed");
  }

  const credentials = parseSignIn(form);
  if ("error" in credentials) {
    return backToForm(credentials.error);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return backToForm("not-configured");
  }

  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) {
    return backToForm(toAuthErrorCode("sign-in", error));
  }

  return context.redirect("/dashboard");
};
