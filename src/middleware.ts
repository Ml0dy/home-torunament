import { defineMiddleware } from "astro:middleware";
import { createClient } from "@/lib/supabase";

const PROTECTED_ROUTES = ["/dashboard", "/tournaments"];
const SIGNED_OUT_ROUTES = ["/auth/signin", "/auth/signup"];

export const onRequest = defineMiddleware(async (context, next) => {
  // Pages reuse this client: a second one would refresh an expired session again with the same single-use token.
  const supabase = createClient(context.request.headers, context.cookies);
  context.locals.supabase = supabase;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    context.locals.user = user ?? null;
  } else {
    context.locals.user = null;
  }

  const isOneOf = (routes: string[]) => routes.some((route) => context.url.pathname.startsWith(route));

  if (isOneOf(PROTECTED_ROUTES) && !context.locals.user) {
    return context.redirect("/auth/signin");
  }

  if (isOneOf(SIGNED_OUT_ROUTES) && context.locals.user) {
    return context.redirect("/dashboard");
  }

  // Every page depends on who is signed in, also the home page, so none may come back from a cache.
  const response = await next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
});
