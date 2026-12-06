import { createClient } from '@supabase/supabase-js';
import { supabaseUrl as getUrl, supabaseAnonKey as getAnonKey, supabaseServiceRoleKey as getServiceRoleKey } from '@/lib/env';

const supabaseUrl = getUrl();
const supabaseAnonKey = getAnonKey();
const supabaseServiceRoleKey = getServiceRoleKey();

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client with service role key for server-side operations
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});
