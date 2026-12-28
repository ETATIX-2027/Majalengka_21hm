import { json, preflight } from "../_shared/cors.ts";
import { adminClient } from "../_shared/supabase.ts";
import { sha256Hex } from "../_shared/validate.ts";

/**
 * Endpoint publik dengan token akses peserta (pola magic-link):
 * POST { registration_id, access_token }
 * Mengembalikan HANYA data milik pemegang token — data peserta lain
 * tidak mungkin diambil karena access_token acak 64-hex dan hanya
 * disimpan sebagai hash SHA-256 di database.
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => null);
    const registrationId = String(body?.registration_id || "");
    const accessToken = String(body?.access_token || "");

    if (!/^[0-9a-f-]{36}$/i.test(registrationId) || accessToken.length < 32) {
      return json({ error: "Tautan pendaftaran tidak valid." }, 400);
    }

    const admin = adminClient();
    const { data: reg, error } = await admin
      .from("registrations")
      .select(
        "id, registration_number, status, rejection_reason, full_name, birth_place, birth_date," +
        "gender, id_type, id_number, whatsapp, email, address, bib_name, jersey_size," +
        "emergency_name, emergency_phone, price_idr, created_at, access_token_hash," +
        "categories(name, distance_km), tickets(ticket_number, issued_at)",
      )
      .eq("id", registrationId)
      .maybeSingle();

    if (error || !reg) {
      return json({ error: "Data pendaftaran tidak ditemukan." }, 404);
    }
    if (!reg.access_token_hash || (await sha256Hex(accessToken)) !== reg.access_token_hash) {
      return json({ error: "Akses ditolak — token tidak sah." }, 403);
    }

    return json({
      registration: {
        id: reg.id,
        registration_number: reg.registration_number,
        status: reg.status,
        rejection_reason: reg.rejection_reason,
        full_name: reg.full_name,
        birth_place: reg.birth_place,
        birth_date: reg.birth_date,
        gender: reg.gender,
        id_type: reg.id_type,
        id_number: reg.id_number,
        whatsapp: reg.whatsapp,
        email: reg.email,
        address: reg.address,
        bib_name: reg.bib_name,
        jersey_size: reg.jersey_size,
        emergency_name: reg.emergency_name,
        emergency_phone: reg.emergency_phone,
        price_idr: reg.price_idr,
        category_name: reg.categories?.name ?? "-",
        created_at: reg.created_at,
        ticket_number: reg.tickets?.ticket_number ?? null,
        ticket_issued_at: reg.tickets?.issued_at ?? null,
      },
    });
  } catch (err) {
    return json({ error: `Kesalahan server: ${String(err).slice(0, 200)}` }, 500);
  }
});
