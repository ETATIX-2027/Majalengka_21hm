import { json, preflight } from "../_shared/cors.ts";
import { requireAdmin, logActivity } from "../_shared/admin-auth.ts";
import { sendEmail, emailConfigured } from "../_shared/notify.ts";
import { EVENT } from "../_shared/event.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireAdmin(req);
  if (!ctx) return json({ error: "Akses ditolak — admin tidak terverifikasi." }, 401);

  try {
    const body = await req.json().catch(() => null);
    const registrationId = String(body?.registration_id || "");
    const reason = String(body?.reason || "").trim();

    if (!/^[0-9a-f-]{36}$/i.test(registrationId)) {
      return json({ error: "ID pendaftaran tidak valid." }, 400);
    }
    if (reason.length < 10 || reason.length > 500) {
      return json({ error: "Alasan penolakan wajib 10–500 karakter." }, 400);
    }

    const { admin } = ctx;

    const { data: reg, error: regErr } = await admin
      .from("registrations")
      .select("id, registration_number, status, full_name, email")
      .eq("id", registrationId)
      .maybeSingle();

    if (regErr || !reg) return json({ error: "Pendaftaran tidak ditemukan." }, 404);
    if (reg.status === "confirmed") {
      return json({ error: "Pendaftaran sudah dikonfirmasi — tidak bisa ditolak." }, 409);
    }
    if (reg.status === "rejected") {
      return json({ ok: true, already_rejected: true, message: "Sudah ditolak sebelumnya." });
    }

    const { data: updated, error: updateErr } = await admin
      .from("registrations")
      .update({
        status: "rejected",
        rejection_reason: reason,
        rejected_at: new Date().toISOString(),
        reviewed_by: ctx.adminUserId,
      })
      .eq("id", registrationId)
      .eq("status", "pending")
      .select("id, registration_number")
      .maybeSingle();

    if (updateErr) return json({ error: "Gagal memperbarui status." }, 500);
    if (!updated) {
      return json({ error: "Status berubah sebelum penolakan selesai. Muat ulang data." }, 409);
    }

    // Beri tahu peserta via email (best-effort; hasil tercatat di activity log).
    let notified = false;
    let notifyError: string | null = null;
    if (emailConfigured()) {
      const res = await sendEmail(
        reg.email,
        `Pembayaran Ditolak — ${reg.registration_number} · ${EVENT.name}`,
        `<p>Halo <strong>${reg.full_name}</strong>,</p>
         <p>Mohon maaf, bukti pembayaran pendaftaran Anda dengan nomor
         <strong>${reg.registration_number}</strong> <strong style="color:#ad3d39">tidak dapat diverifikasi</strong>.</p>
         <p><strong>Alasan:</strong> ${reason.replace(/</g, "&lt;")}</p>
         <p>Silakan hubungi panitia untuk informasi lebih lanjut atau daftar ulang dengan bukti pembayaran yang benar.</p>
         <p style="font-size:12px;color:#607084">Panitia ${EVENT.name}</p>`,
      );
      notified = res.ok;
      if (!res.ok) notifyError = res.error ?? null;
    } else {
      notifyError = "RESEND_API_KEY / EMAIL_FROM belum dikonfigurasi";
    }

    await logActivity(ctx.admin, ctx.adminEmail, "reject_payment", registrationId, {
      reason,
      participant_notified: notified,
      notify_error: notifyError,
    });

    return json({ ok: true, participant_notified: notified, notify_error: notifyError });
  } catch (err) {
    return json({ error: `Kesalahan server: ${String(err).slice(0, 200)}` }, 500);
  }
});
