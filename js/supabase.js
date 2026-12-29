/* =========================================
   MERIDIAN
   SUPABASE INITIALIZATION
========================================= */

const SUPABASE_URL = "https://ilbgawqnzetwcitbwntq.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_4-_OkDIZFKoudJltuwJJ5g_NMxT6VXa";

const meridianSupabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);

window.meridianSupabase = meridianSupabase;

console.log("Meridian Supabase connection initialized.");
