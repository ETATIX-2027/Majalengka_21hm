/**
 * config/config.js — Konfigurasi situs MAJALENGKA HALF MARATHON 21.1 (DitiketinAja).
 *
 * Nilai di bawah adalah KUNCI PUBLIK (publishable/anon key) Supabase.
 * Kunci ini memang dirancang untuk diekspos ke browser — keamanan data
 * sepenuhnya dijaga oleh Row Level Security dan Edge Functions di server.
 *
 * Kunci RAHASIA (SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, WHATSAPP_API_TOKEN)
 * HANYA disimpan sebagai environment secrets Supabase — tidak pernah
 * ditulis di file frontend.
 */
window.DITIKETIN_CONFIG = {
  backendBaseUrl: "https://ditiketinaja.com",
  turnstileSitekey: "0x4AAAAAAFcjOUF9RE5lKo9g",
  csrfToken: "PLACEHOLDER_CSRF_TOKEN",
  supabase: {
    url: "https://vxpeicwcyyfrrsfkdclp.supabase.co",
    anonKey: "sb_publishable_uXI56_HBmBnM4Tt9ZjkyUw_IvjjXWmB",
  },
};
