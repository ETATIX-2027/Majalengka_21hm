import { json, preflight } from "../_shared/cors.ts";
import { adminClient } from "../_shared/supabase.ts";

/**
 * Validasi QR Code e-ticket (dipakai panitia saat check-in).
 * Mendukung GET  ?t=<qr_token>  (pindai langsung dari QR) dan
 *        POST { qr_token }.
 * Token 64-hex dibuat database — tidak bisa ditebak atau dipalsukan.
 * Hanya mengembalikan info minimal yang dibutuhkan verifikasi lapangan.
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();

  let token = "";
  if (req.method === "GET") {
    token = new URL(req.url).searchParams.get("t") || "";
  } else if (req.method === "POST") {
    const body = await req.json().catch(() => null);
    token = String(body?.qr_token || body?.token || "");
  } else {
    return json({ error: "Method not allowed" }, 405);
  }

  token = token.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(token)) {
    return json({ valid: false, reason: "Format token tidak valid." }, 400);
  }

  try {
    const admin = adminClient();
    const { data, error } = await admin
      .from("tickets")
      .select(
        "ticket_number, issued_at, qr_token, registrations(status, full_name, registration_number, categories(name))",
      )
      .eq("qr_token", token)
      .maybeSingle();

    if (error) return json({ valid: false, reason: "Kesalahan server." }, 500);
    if (!data) return json({ valid: false, reason: "Tiket tidak dikenal." }, 404);

    if (data.registrations?.status !== "confirmed") {
      return json({
        valid: false,
        reason: `Status pendaftaran: ${data.registrations?.status ?? "tidak diketahui"}.`,
        ticket_number: data.ticket_number,
      }, 409);
    }

    return json({
      valid: true,
      ticket_number: data.ticket_number,
      registration_number: data.registrations?.registration_number,
      full_name: data.registrations?.full_name,
      category: data.registrations?.categories?.name,
      issued_at: data.issued_at,
    });
  } catch (err) {
    return json({ valid: false, reason: `Kesalahan server: ${String(err).slice(0, 120)}` }, 500);
  }
});
