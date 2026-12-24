import type { APIRoute } from "astro";
import type { AuthErrorCode } from "@/lib/auth-rules";
import { parseSignUp, toAuthErrorCode } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const backToForm = (error: AuthErrorCode) => context.redirect(`/auth/signup?error=${error}`);

  const form = await context.request.formData().catch(() => null);
  if (!form) {
    return backToForm("failed");
  }

  const credentials = parseSignUp(form);
  if ("error" in credentials) {
    return backToForm(credentials.error);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return backToForm("not-configured");
  }

  const { data, error } = await supabase.auth.signUp(credentials);
  if (error) {
    return backToForm(toAuthErrorCode("sign-up", error));
  }

  // Happens only when "Confirm email" is turned on in Supabase: the account exists, but nobody is signed in.
  if (!data.session) {
    return context.redirect("/auth/signin?error=signed-up-not-in");
  }

  return context.redirect("/dashboard");
};
