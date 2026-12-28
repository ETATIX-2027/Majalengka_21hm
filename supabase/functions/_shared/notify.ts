/**
 * Pengiriman email (Resend) dan WhatsApp (provider generik) dari server.
 * Seluruh kredensial dibaca dari environment secrets Supabase:
 *   RESEND_API_KEY     — API key Resend (https://resend.com)
 *   EMAIL_FROM         — alamat pengirim, mis. "Majalengka Half Marathon <no-reply@domainanda.com>"
 *   WHATSAPP_API_URL   — endpoint provider WhatsApp, mis. https://graph.facebook.com/v20.0/<ID>/messages
 *                        atau provider kompatibel (Fonnte, Wablas, dsb.) yang menerima JSON di bawah.
 *   WHATSAPP_API_TOKEN — token/authorization provider WhatsApp.
 *
 * Jika kredensial belum diisi, pengiriman GAGAL dengan pesan jelas — tidak
 * pernah dipalsukan sebagai "terkirim".
 */

export interface SendResult {
  ok: boolean;
  providerMessageId?: string;
  error?: string;
}

export function emailConfigured(): boolean {
  return Boolean(Deno.env.get("RESEND_API_KEY") && Deno.env.get("EMAIL_FROM"));
}

export function whatsappConfigured(): boolean {
  return Boolean(Deno.env.get("WHATSAPP_API_URL") && Deno.env.get("WHATSAPP_API_TOKEN"));
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
): Promise<SendResult> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  if (!apiKey || !from) {
    return { ok: false, error: "RESEND_API_KEY / EMAIL_FROM belum dikonfigurasi" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: `Resend ${res.status}: ${JSON.stringify(body).slice(0, 300)}` };
    }
    return { ok: true, providerMessageId: body.id ?? null };
  } catch (err) {
    return { ok: false, error: `Resend exception: ${String(err).slice(0, 300)}` };
  }
}

/**
 * Mengirim pesan WhatsApp teks melalui provider yang kompatibel.
 * Format payload mengikuti WhatsApp Cloud API (Meta). Provider lain yang
 * menerima { target, message } dapat disesuaikan di satu tempat ini.
 */
export async function sendWhatsApp(to: string, message: string): Promise<SendResult> {
  const apiUrl = Deno.env.get("WHATSAPP_API_URL");
  const token = Deno.env.get("WHATSAPP_API_TOKEN");
  if (!apiUrl || !token) {
    return { ok: false, error: "WHATSAPP_API_URL / WHATSAPP_API_TOKEN belum dikonfigurasi" };
  }
  const payloadTarget = String(apiUrl).includes("graph.facebook.com")
    ? { messaging_product: "whatsapp", to, type: "text", text: { body: message } }
    : { target: to, message };
  try {
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payloadTarget),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: `WhatsApp provider ${res.status}: ${JSON.stringify(body).slice(0, 300)}` };
    }
    return { ok: true, providerMessageId: body?.messages?.[0]?.id ?? body?.id ?? null };
  } catch (err) {
    return { ok: false, error: `WhatsApp exception: ${String(err).slice(0, 300)}` };
  }
}

export function ticketEmailHtml(params: {
  fullName: string;
  registrationNumber: string;
  ticketNumber: string;
  categoryName: string;
  downloadUrl: string;
  eventName: string;
}): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f5f8;font-family:Arial,Helvetica,sans-serif;color:#151b2e">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #dce3eb">
    <div style="background:#00054a;color:#fff;padding:26px 28px;text-align:center">
      <div style="font-size:12px;letter-spacing:.25em;color:#f4d77d;font-weight:bold">E-TICKET TERBIT</div>
      <div style="font-size:20px;font-weight:bold;margin-top:8px">${params.eventName}</div>
    </div>
    <div style="padding:28px">
      <p>Halo <strong>${params.fullName}</strong>,</p>
      <p>Pembayaran pendaftaran Anda telah <strong style="color:#26704c">diverifikasi</strong> dan E-Ticket Anda telah diterbitkan.</p>
      <table style="width:100%;border-collapse:collapse;margin:18px 0">
        <tr><td style="padding:8px 0;border-bottom:1px dashed #dce3eb;color:#607084">No. Registrasi</td><td style="padding:8px 0;border-bottom:1px dashed #dce3eb;text-align:right;font-weight:bold">${params.registrationNumber}</td></tr>
        <tr><td style="padding:8px 0;border-bottom:1px dashed #dce3eb;color:#607084">No. Tiket</td><td style="padding:8px 0;border-bottom:1px dashed #dce3eb;text-align:right;font-weight:bold">${params.ticketNumber}</td></tr>
        <tr><td style="padding:8px 0;color:#607084">Kategori</td><td style="padding:8px 0;text-align:right;font-weight:bold">${params.categoryName}</td></tr>
      </table>
      <p style="text-align:center;margin:24px 0">
        <a href="${params.downloadUrl}" style="display:inline-block;background:#00054a;color:#fff;text-decoration:none;font-weight:bold;padding:13px 30px;border-radius:8px">UNDUH E-TICKET (PDF)</a>
      </p>
      <p style="font-size:12px;color:#607084;line-height:1.6">Tautan unduh berlaku 24 jam. Tunjukkan QR Code pada E-Ticket saat race pack collection di lokasi event. Simpan email ini sebagai bukti pendaftaran resmi Anda.</p>
    </div>
    <div style="background:#f6f8fb;padding:16px 28px;font-size:11px;color:#607084;text-align:center">
      Panitia ${params.eventName} — email otomatis, mohon tidak dibalas.
    </div>
  </div></body></html>`;
}

export function ticketWaMessage(params: {
  fullName: string;
  ticketNumber: string;
  registrationNumber: string;
  downloadUrl: string;
}): string {
  return (
    `✅ *E-TICKET ${params.ticketNumber}*\n\n` +
    `Halo ${params.fullName}, pembayaran pendaftaran Anda telah diverifikasi.\n` +
    `No. Registrasi: ${params.registrationNumber}\n` +
    `No. Tiket: ${params.ticketNumber}\n\n` +
    `Unduh E-Ticket Anda (berlaku 24 jam):\n${params.downloadUrl}\n\n` +
    `Tunjukkan QR Code saat race pack collection. Terima kasih!`
  );
}
