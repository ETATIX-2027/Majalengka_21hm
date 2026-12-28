import { json, preflight } from "../_shared/cors.ts";
import { requireAdmin, logActivity } from "../_shared/admin-auth.ts";
import { processQueuedDeliveries } from "../_shared/deliver.ts";

/**
 * Kirim ulang e-ticket (email + WhatsApp) untuk tiket yang SUDAH ada.
 * Tidak pernah membuat tiket baru — hanya antrean pengiriman baru.
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireAdmin(req);
  if (!ctx) return json({ error: "Akses ditolak — admin tidak terverifikasi." }, 401);

  try {
    const body = await req.json().catch(() => null);
    const ticketId = String(body?.ticket_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(ticketId)) {
      return json({ error: "ID tiket tidak valid." }, 400);
    }

    const { admin } = ctx;

    const { data: ticket, error: tErr } = await admin
      .from("tickets")
      .select(
        "id, ticket_number, pdf_path, registrations(registration_id:id, email, whatsapp, status)",
      )
      .eq("id", ticketId)
      .maybeSingle();

    if (tErr || !ticket) return json({ error: "Tiket tidak ditemukan." }, 404);
    if (!ticket.pdf_path) {
      return json({ error: "PDF tiket belum tersedia — buat ulang melalui konfirmasi." }, 409);
    }

    await admin.from("ticket_deliveries").insert([
      { ticket_id: ticket.id, channel: "email", recipient: ticket.registrations.email, status: "queued" },
      { ticket_id: ticket.id, channel: "whatsapp", recipient: ticket.registrations.whatsapp, status: "queued" },
    ]);

    const dispatch = await processQueuedDeliveries(admin, 10);

    await logActivity(ctx.admin, ctx.adminEmail, "resend_ticket", ticket.registrations?.registration_id ?? null, {
      ticket_number: ticket.ticket_number,
      dispatch,
    });

    return json({ ok: true, ticket_number: ticket.ticket_number, dispatch });
  } catch (err) {
    return json({ error: `Kesalahan server: ${String(err).slice(0, 200)}` }, 500);
  }
});
