import { json, preflight } from "../_shared/cors.ts";
import { requireAdmin, logActivity } from "../_shared/admin-auth.ts";
import { processQueuedDeliveries } from "../_shared/deliver.ts";

/**
 * Memproses antrean pengiriman e-ticket.
 * Dipanggil dari tombol dashboard "Proses Antrean" dan/atau terjadwal
 * (Supabase Dashboard → Database → Cron, atau pg_cron yang memanggil
 * endpoint ini dengan service key).
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireAdmin(req);
  if (!ctx) return json({ error: "Akses ditolak — admin tidak terverifikasi." }, 401);

  try {
    const body = await req.json().catch(() => ({}));
    const limit = Math.min(Math.max(Number(body?.limit) || 20, 1), 100);

    const summary = await processQueuedDeliveries(ctx.admin, limit);

    await logActivity(ctx.admin, ctx.adminEmail, "dispatch_deliveries", null, summary);

    return json({ ok: true, ...summary });
  } catch (err) {
    return json({ error: `Kesalahan server: ${String(err).slice(0, 200)}` }, 500);
  }
});
