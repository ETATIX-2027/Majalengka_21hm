import { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { sendEmail, sendWhatsApp, ticketEmailHtml, ticketWaMessage } from "./notify.ts";
import { EVENT } from "./event.ts";

export interface DispatchSummary {
  processed: number;
  sent: number;
  failed: number;
  remaining: number;
}

/**
 * Memproses antrean pengiriman e-ticket (email + WhatsApp).
 * Status hanya menjadi "sent" bila provider mengonfirmasi keberhasilan;
 * kegagalan tercatat lengkap untuk retry — dan retry TIDAK pernah membuat
 * tiket baru (tiket dibuat sekali di admin-confirm-payment).
 */
export async function processQueuedDeliveries(
  admin: SupabaseClient,
  limit = 20,
): Promise<DispatchSummary> {
  const { data: queue, error } = await admin
    .from("ticket_deliveries")
    .select(
      "id, channel, recipient, ticket_id, tickets(pdf_path, ticket_number, qr_token, " +
      "registrations(full_name, registration_number, email, whatsapp, categories(name)))",
    )
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error || !queue) {
    return { processed: 0, sent: 0, failed: 0, remaining: 0 };
  }

  let sent = 0, failed = 0;

  for (const item of queue) {
    const ticket = item.tickets;
    const reg = ticket?.registrations;
    if (!ticket || !reg || !ticket.pdf_path) {
      await admin.from("ticket_deliveries").update({
        status: "failed",
        error_message: "Data tiket/PDF tidak lengkap",
        attempts: (item.attempts ?? 0) + 1,
      }).eq("id", item.id);
      failed++;
      continue;
    }

    const { data: signed } = await admin.storage
      .from("e-tickets")
      .createSignedUrl(ticket.pdf_path, 60 * 60 * 24);
    const downloadUrl = signed?.signedUrl ?? "";

    let result: { ok: boolean; providerMessageId?: string; error?: string };
    if (item.channel === "email") {
      result = await sendEmail(
        reg.email,
        `E-Ticket ${ticket.ticket_number} — ${EVENT.name}`,
        ticketEmailHtml({
          fullName: reg.full_name,
          registrationNumber: reg.registration_number,
          ticketNumber: ticket.ticket_number,
          categoryName: reg.categories?.name ?? "-",
          downloadUrl,
          eventName: EVENT.name,
        }),
      );
    } else {
      result = await sendWhatsApp(
        reg.whatsapp,
        ticketWaMessage({
          fullName: reg.full_name,
          ticketNumber: ticket.ticket_number,
          registrationNumber: reg.registration_number,
          downloadUrl,
        }),
      );
    }

    if (result.ok) {
      sent++;
      await admin.from("ticket_deliveries").update({
        status: "sent",
        sent_at: new Date().toISOString(),
        provider_message_id: result.providerMessageId ?? null,
        error_message: null,
        attempts: (item.attempts ?? 0) + 1,
      }).eq("id", item.id);
    } else {
      failed++;
      await admin.from("ticket_deliveries").update({
        status: "failed",
        error_message: (result.error ?? "unknown").slice(0, 500),
        attempts: (item.attempts ?? 0) + 1,
      }).eq("id", item.id);
    }
  }

  const { count: remaining } = await admin
    .from("ticket_deliveries")
    .select("id", { count: "exact", head: true })
    .eq("status", "queued");

  return { processed: queue.length, sent, failed, remaining: remaining ?? 0 };
}
