import { createClient } from "@supabase/supabase-js";
import { supabaseUrl, supabaseAnonKey } from "@/lib/env";

// Plain anon-key client for PUBLIC reads (catalog, homepage content).
// It deliberately does NOT use cookies, so pages that read through it
// (e.g. `export const revalidate = 60`) stay statically generated (ISR)
// instead of becoming dynamic. Row Level Security still applies: the anon
// role can only SELECT from the catalog tables.
export const supabasePublic = createClient(
  supabaseUrl(),
  supabaseAnonKey(),
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);
