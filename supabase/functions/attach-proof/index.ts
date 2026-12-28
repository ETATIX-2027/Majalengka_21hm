import { json, preflight } from "../_shared/cors.ts";
import { adminClient } from "../_shared/supabase.ts";
import { sha256Hex } from "../_shared/validate.ts";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
const ALLOWED_EXT = [".png", ".jpg", ".jpeg", ".webp", ".pdf"];

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => null);
    const registrationId = String(body?.registration_id || "");
    const uploadToken = String(body?.upload_token || "");

    if (!/^[0-9a-f-]{36}$/i.test(registrationId) || uploadToken.length < 32) {
      return json({ error: "Parameter tidak valid." }, 400);
    }

    const admin = adminClient();

    const { data: reg, error: regErr } = await admin
      .from("registrations")
      .select("id, status, upload_token_hash, upload_token_expires_at, proof_uploaded_at")
      .eq("id", registrationId)
      .maybeSingle();

    if (regErr || !reg) return json({ error: "Pendaftaran tidak ditemukan." }, 404);
    if (!reg.upload_token_hash) {
      return json({ error: "Bukti pembayaran sudah terlampir sebelumnya." }, 409);
    }
    if (reg.status !== "pending") {
      return json({ error: "Pendaftaran ini sudah diproses." }, 409);
    }
    if (new Date(reg.upload_token_expires_at).getTime() < Date.now()) {
      return json({ error: "Sesi unggah kedaluwarsa. Silakan ulangi pendaftaran." }, 410);
    }
    if (await sha256Hex(uploadToken) !== reg.upload_token_hash) {
      return json({ error: "Token unggah tidak sah." }, 403);
    }

    // Ambil objek yang diunggah klien ke storage (validasi ukuran dari metadata
    // yang diukur server, bukan klaim klien).
    const { data: objects, error: listErr } = await admin.storage
      .from("payment-proofs")
      .list(registrationId, { limit: 10, sortBy: { column: "created_at", order: "desc" } });

    if (listErr) return json({ error: "Gagal memeriksa berkas unggahan." }, 500);
    const validObjects = (objects || []).filter((o) => o.id && o.name !== ".emptyFolderPlaceholder");
    if (validObjects.length === 0) {
      return json({ error: "Berkas bukti pembayaran belum ditemukan. Unggah ulang." }, 400);
    }

    const target = validObjects[0];
    const filePath = `${registrationId}/${target.name}`;
    const lower = target.name.toLowerCase();

    if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
      await admin.storage.from("payment-proofs").remove([filePath]);
      return json({ error: "Format berkas tidak diizinkan (hanya JPG, PNG, WebP, PDF)." }, 400);
    }
    const size = target.metadata?.size ?? 0;
    if (size > MAX_FILE_BYTES) {
      await admin.storage.from("payment-proofs").remove([filePath]);
      return json({ error: "Ukuran berkas melebihi 5 MB." }, 400);
    }
    const mimeType = String(target.metadata?.mimetype || "").toLowerCase();
    if (mimeType && !ALLOWED_MIME.includes(mimeType)) {
      await admin.storage.from("payment-proofs").remove([filePath]);
      return json({ error: "Jenis berkas tidak diizinkan." }, 400);
    }

    // Hapus sisa objek lain (mis. unggahan ulang) agar 1 registrasi = 1 berkas.
    const extraPaths = validObjects.slice(1).map((o) => `${registrationId}/${o.name}`);
    if (extraPaths.length) await admin.storage.from("payment-proofs").remove(extraPaths);

    const { error: proofErr } = await admin.from("payment_proofs").insert({
      registration_id: registrationId,
      file_path: filePath,
      file_name: target.name,
      file_size: size,
      mime_type: mimeType || "application/octet-stream",
    });
    if (proofErr) {
      return json({ error: `Gagal mencatat bukti pembayaran: ${proofErr.message}` }, 500);
    }

    // Token unggah sekali pakai — hanguskan.
    const { error: updateErr } = await admin
      .from("registrations")
      .update({
        upload_token_hash: null,
        upload_token_expires_at: null,
        proof_uploaded_at: new Date().toISOString(),
      })
      .eq("id", registrationId);
    if (updateErr) return json({ error: "Gagal memfinalisasi pendaftaran." }, 500);

    return json({
      ok: true,
      registration_id: registrationId,
      file_path: filePath,
      file_size: size,
    });
  } catch (err) {
    return json({ error: `Kesalahan server: ${String(err).slice(0, 200)}` }, 500);
  }
});
