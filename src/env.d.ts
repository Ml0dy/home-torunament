declare namespace App {
  interface Locals {
    user: import("@supabase/supabase-js").User | null;
    /** The request's only database client; null when Supabase is not configured. */
    supabase: import("@supabase/supabase-js").SupabaseClient | null;
  }
}
