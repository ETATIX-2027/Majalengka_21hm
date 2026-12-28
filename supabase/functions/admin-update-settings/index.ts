import { json, preflight } from "../_shared/cors.ts";
import { requireAdmin, logActivity } from "../_shared/admin-auth.ts";

const ALLOWED_KEYS = new Set(["admin_notification_email", "notify_new_registration"]);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireAdmin(req);
  if (!ctx) return json({ error: "Akses ditolak — admin tidak terverifikasi." }, 401);

  try {
    const body = await req.json().catch(() => null);
    const settings: Record<string, string> = body?.settings ?? {};
    const entries = Object.entries(settings).filter(([k]) => ALLOWED_KEYS.has(k));

    if (entries.length === 0) {
      return json({ error: "Tidak ada pengaturan yang valid untuk diperbarui." }, 400);
    }

    if ("admin_notification_email" in settings) {
      const email = String(settings.admin_notification_email || "").trim();
      if (email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
        return json({ error: "Format email notifikasi tidak valid." }, 400);
      }
    }
    if ("notify_new_registration" in settings) {
      const v = String(settings.notify_new_registration);
      if (v !== "true" && v !== "false") {
        return json({ error: "Nilai notify_new_registration harus 'true' atau 'false'." }, 400);
      }
    }

    const { admin } = ctx;
    for (const [key, value] of entries) {
      const { error } = await admin
        .from("admin_settings")
        .update({ value: String(value), updated_at: new Date().toISOString() })
        .eq("key", key);
      if (error) return json({ error: `Gagal menyimpan ${key}.` }, 500);
    }

    await logActivity(ctx.admin, ctx.adminEmail, "update_settings", null, {
      updated_keys: entries.map(([k]) => k),
    });

    return json({ ok: true, updated: Object.fromEntries(entries) });
  } catch (err) {
    return json({ error: `Kesalahan server: ${String(err).slice(0, 200)}` }, 500);
  }
});
