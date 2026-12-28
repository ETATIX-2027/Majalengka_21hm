import { json, preflight } from "../_shared/cors.ts";
import { adminClient } from "../_shared/supabase.ts";
import { validateRegistration, sha256Hex, secureToken } from "../_shared/validate.ts";
import { sendEmail, emailConfigured } from "../_shared/notify.ts";

const UPLOAD_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 jam
const MAX_PER_EMAIL_PER_HOUR = 5;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => null);
    if (!body) return json({ error: "Body JSON tidak valid." }, 400);

    const { data: input, error: vErr } = validateRegistration(body);
    if (vErr || !input) return json({ error: vErr || "Data tidak valid." }, 400);

    const admin = adminClient();

    // Validasi kategori terhadap database (harga TIDAK dikirim klien).
    const { data: category, error: catErr } = await admin
      .from("categories")
      .select("id, name, price_idr, is_active")
      .or(`name.eq.${input.category.replace(/,/g, "\\,")},slug.eq.${input.category}`)
      .eq("is_active", true)
      .maybeSingle();
    if (catErr) return json({ error: "Gagal memeriksa kategori." }, 500);
    if (!category) return json({ error: "Kategori lomba tidak dikenal." }, 400);

    // Cegah pendaftaran ganda berdasarkan nomor identitas.
    const { data: dupId } = await admin
      .from("registrations")
      .select("registration_number")
      .eq("id_number", input.id_number)
      .maybeSingle();
    if (dupId) {
      return json({
        error: `Nomor identitas ini sudah terdaftar (No. Registrasi ${dupId.registration_number}). Satu dokumen identitas hanya boleh mendaftar satu kali.`,
      }, 409);
    }

    // Rate limit sederhana: maksimum N pendaftaran per email per jam.
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recentCount } = await admin
      .from("registrations")
      .select("id", { count: "exact", head: true })
      .eq("email", input.email)
      .gte("created_at", oneHourAgo);
    if ((recentCount ?? 0) >= MAX_PER_EMAIL_PER_HOUR) {
      return json({ error: "Terlalu banyak pendaftaran dari email ini dalam satu jam. Coba lagi nanti." }, 429);
    }

    const accessToken = secureToken();
    const uploadToken = secureToken();

    const { data: registration, error: insertErr } = await admin
      .from("registrations")
      .insert({
        category_id: category.id,
        price_idr: category.price_idr,
        full_name: input.full_name,
        birth_place: input.birth_place,
        birth_date: input.birth_date,
        gender: input.gender,
        id_type: input.id_type,
        id_number: input.id_number,
        whatsapp: input.whatsapp,
        email: input.email,
        address: input.address,
        bib_name: input.bib_name,
        jersey_size: input.jersey_size,
        emergency_name: input.emergency_name,
        emergency_phone: input.emergency_phone,
        status: "pending",
        access_token_hash: await sha256Hex(accessToken),
        upload_token_hash: await sha256Hex(uploadToken),
        upload_token_expires_at: new Date(Date.now() + UPLOAD_TOKEN_TTL_MS).toISOString(),
      })
      .select("id, registration_number")
      .single();

    if (insertErr || !registration) {
      const msg = insertErr?.message || "Gagal menyimpan pendaftaran.";
      if (insertErr?.code === "23505") {
        return json({ error: "Nomor identitas ini sudah terdaftar." }, 409);
      }
      return json({ error: `Gagal menyimpan pendaftaran: ${msg}` }, 500);
    }

    // Notifikasi admin (best-effort, tidak memblokir alur peserta).
    try {
      const { data: settings } = await admin
        .from("admin_settings")
        .select("key, value")
        .in("key", ["admin_notification_email", "notify_new_registration"]);
      const map: Record<string, string> = {};
      for (const s of settings ?? []) map[s.key] = s.value;
      const notifyEmail = (map.admin_notification_email || "").trim();
      if (map.notify_new_registration !== "false" && notifyEmail && emailConfigured()) {
        await sendEmail(
          notifyEmail,
          `[Pendaftaran Baru] ${registration.registration_number} — ${input.full_name}`,
          `<p>Pendaftaran baru masuk:</p>
           <p><b>${input.full_name}</b> — ${category.name} (Rp ${Number(category.price_idr).toLocaleString("id-ID")})<br>
           No. Registrasi: <b>${registration.registration_number}</b><br>
           WhatsApp: ${input.whatsapp}<br>Email: ${input.email}</p>
           <p>Buka dashboard admin untuk memverifikasi pembayaran.</p>`,
        );
      }
    } catch (_e) {
      // Notifikasi admin bersifat opsional — kegagalannya tidak menggagalkan pendaftaran.
    }

    return json({
      registration_id: registration.id,
      registration_number: registration.registration_number,
      access_token: accessToken,
      upload_token: uploadToken,
      upload_expires_in_ms: UPLOAD_TOKEN_TTL_MS,
    });
  } catch (err) {
    return json({ error: `Kesalahan server: ${String(err).slice(0, 200)}` }, 500);
  }
});
