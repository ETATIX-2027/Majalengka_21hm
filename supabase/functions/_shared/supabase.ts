import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

/**
 * Klien dengan SERVICE ROLE — HANYA untuk digunakan di dalam Edge Function
 * (server-side). Key dibaca dari environment secrets Supabase, tidak pernah
 * dikirim ke browser.
 */
export function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Klien publik (anon key) — dipakai untuk memverifikasi JWT pengirim permintaan
 * terhadap Auth server, bukan untuk membypass RLS.
 */
export function publicClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
