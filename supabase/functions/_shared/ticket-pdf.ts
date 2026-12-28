import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import QRCode from "npm:qrcode@1.5.4";

const LOGO_B64 = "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";

const NAVY = rgb(0 / 255, 5 / 255, 74 / 255);
const GOLD = rgb(212 / 255, 175 / 255, 55 / 255);
const DARK = rgb(21 / 255, 27 / 255, 46 / 255);
const GRAY = rgb(96 / 255, 112 / 255, 132 / 255);
const LIGHT = rgb(246 / 255, 248 / 255, 251 / 255);

/** pdf-lib font standar hanya mendukung Latin-1 — amankan teks sebelum digambar. */
function safe(text: string): string {
  return String(text ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

export interface TicketPdfData {
  fullName: string;
  registrationNumber: string;
  ticketNumber: string;
  categoryName: string;
  jerseySize: string;
  bibName: string;
  qrToken: string;
  verifyUrl: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
}

export async function buildTicketPdf(data: TicketPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`E-Ticket ${data.ticketNumber} — ${data.eventName}`);
  doc.setAuthor(data.eventName);

  const W = 595.28, H = 419.53;
  const page = doc.addPage([W, H]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Latar & bilah kop
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 0, y: H - 86, width: W, height: 86, color: NAVY });
  page.drawRectangle({ x: 0, y: H - 90, width: W, height: 4, color: GOLD });

  page.drawText(safe(data.eventName), {
    x: 36, y: H - 44, size: 21, font: bold, color: rgb(1, 1, 1),
  });
  page.drawText(safe(`E-TICKET RESMI · ${data.eventDate}`), {
    x: 36, y: H - 64, size: 10.5, font, color: GOLD,
  });

  // Logo (PNG tersemat)
  try {
    const logoBytes = Uint8Array.from(
      atob(LOGO_B64),
      (c) => c.charCodeAt(0),
    );
    const logo = await doc.embedPng(logoBytes);
    const ls = 58;
    page.drawRectangle({
      x: W - 36 - ls, y: H - 22 - ls, width: ls, height: ls,
      color: rgb(1, 1, 1), borderColor: GOLD, borderWidth: 1, borderRadius: 6,
    });
    page.drawImage(logo, {
      x: W - 36 - ls + 4, y: H - 22 - ls + 4, width: ls - 8, height: ls - 8,
    });
  } catch (_e) {
    // Logo bersifat opsional — tiket tetap terbit tanpa logo.
  }

  // Detail peserta (kiri)
  const rows: Array<[string, string]> = [
    ["NAMA PESERTA", data.fullName],
    ["NO. REGISTRASI", data.registrationNumber],
    ["NO. TIKET", data.ticketNumber],
    ["KATEGORI LOMBA", data.categoryName],
    ["NAMA BIB", data.bibName],
    ["UKURAN JERSEY", data.jerseySize],
    ["TANGGAL EVENT", data.eventDate],
    ["LOKASI", data.eventLocation],
  ];

  let y = H - 130;
  for (const [label, value] of rows) {
    page.drawText(safe(label), { x: 36, y, size: 8, font: bold, color: GRAY });
    page.drawText(safe(value), { x: 36, y: y - 14, size: 12.5, font: bold, color: DARK });
    page.drawLine({
      start: { x: 36, y: y - 22 }, end: { x: 330, y: y - 22 },
      thickness: 0.6, color: rgb(220 / 255, 227 / 255, 235 / 255),
    });
    y -= 38;
  }

  // Panel QR (kanan)
  const qrSize = 148;
  const qx = W - 48 - qrSize, qy = 96;
  page.drawRectangle({
    x: qx - 14, y: qy - 30, width: qrSize + 28, height: qrSize + 92,
    color: LIGHT, borderColor: rgb(220 / 255, 227 / 255, 235 / 255),
    borderWidth: 1, borderRadius: 10,
  });
  page.drawText(safe("TUNJUKKAN QR INI SAAT CHECK-IN"), {
    x: qx - 4, y: qy + qrSize + 26, size: 7.5, font: bold, color: GRAY,
  });

  const qrPng = await doc.embedPng(
    new Uint8Array(
      await QRCode.toBuffer(data.verifyUrl, { type: "png", width: 512, margin: 1 }),
    ),
  );
  page.drawImage(qrPng, { x: qx, y: qy + 10, width: qrSize, height: qrSize });

  const tn = safe(data.ticketNumber);
  const tnWidth = bold.widthOfTextAtSize(tn, 11);
  page.drawText(tn, {
    x: qx + (qrSize - tnWidth) / 2, y: qy - 8, size: 11, font: bold, color: NAVY,
  });

  // Footer
  page.drawText(safe("QR Code memuat token verifikasi unik — divalidasi langsung ke server panitia."), {
    x: 36, y: 40, size: 8.5, font, color: GRAY,
  });
  page.drawText(safe("Tiket ini sah bila token terverifikasi dan nomor tiket sesuai data panitia."), {
    x: 36, y: 27, size: 8.5, font, color: GRAY,
  });
  page.drawRectangle({ x: 0, y: 0, width: W, height: 12, color: NAVY });

  return doc.save();
}
