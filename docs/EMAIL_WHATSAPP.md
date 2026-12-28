# Konfigurasi Email & WhatsApp

Pengiriman notifikasi dilakukan **100% server-side** dari Edge Functions.
API key hanya hidup di environment secrets Supabase — tidak pernah di
HTML/JavaScript frontend maupun repository.

## 1. Email — Resend (disarankan)

### Aktivasi

1. Daftar/login di [resend.com](https://resend.com) (free tier: 100 email/hari,
   3000/bulan — cukup untuk event skala menengah).
2. Verifikasi domain Anda: **Domains → Add Domain** → ikuti instruksi DNS
   (SPF/DKIM). Bila belum punya domain, bisa memakai
   `onboarding@resend.dev` untuk uji coba (hanya ke email pemilik akun).
3. Buat API key: **API Keys → Create API Key**.

### Set secrets

```bash
supabase secrets set RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxx
supabase secrets set EMAIL_FROM="Majalengka Half Marathon <no-reply@domainanda.com>"
```

### Kapan email terkirim?

| Peristiwa | Penerima | Isi |
|---|---|---|
| Pendaftaran baru (opsional) | `admin_settings.admin_notification_email` | Ringkasan pendaftaran + ajakan verifikasi |
| Pembayaran dikonfirmasi | Email peserta | E-Ticket PDF (taunduh signed URL 24 jam) |
| Pembayaran ditolak | Email peserta | Alasan penolakan |
| Kirim ulang (dashboard) | Email peserta | E-Ticket kembali |

## 2. WhatsApp — Provider Resmi

Sistem kompatibel dengan **Meta WhatsApp Cloud API** (resmi) dan provider
Indonesia populer (**Fonnte**, **Wablas**) — payload otomatis menyesuaikan.

### Opsi A — Meta WhatsApp Cloud API (resmi)

1. Buka [developers.facebook.com](https://developers.facebook.com) → buat app
   tipe **Business** → tambah produk **WhatsApp**.
2. Ambil **Phone Number ID** dan buat **Permanent Access Token**
   (System User → whatsapp_business_messaging permission).
3. Nomor pengirim wajib terverifikasi Meta & template pesan harus disetujui
   untuk pengiriman di luar jendela 24 jam.

```bash
supabase secrets set WHATSAPP_API_URL="https://graph.facebook.com/v20.0/<PHONE_NUMBER_ID>/messages"
supabase secrets set WHATSAPP_API_TOKEN="EAAAAAAAAxxxxxxxxxxxxxx"
```

### Opsi B — Fonnte (praktis untuk Indonesia)

```bash
supabase secrets set WHATSAPP_API_URL="https://api.fonnte.com/send"
supabase secrets set WHATSAPP_API_TOKEN="TOKEN-FONNTE-ANDA"
```

(Fonnte menerima payload `{target, message}` — sudah didukung otomatis.)

### Kapan WhatsApp terkirim?

- Saat pembayaran dikonfirmasi (pesan e-ticket + tautan unduh 24 jam).
- Saat admin menekan "Kirim ulang" di halaman E-Ticket.

## 3. Perilaku Bila Belum Dikonfigurasi

Sistem **tidak pernah memalsukan status terkirim**:

- Baris `ticket_deliveries` berstatus `failed` dengan pesan
  `"RESEND_API_KEY / EMAIL_FROM belum dikonfigurasi"` (atau serupa untuk WA).
- Admin tetap bisa mengunduh PDF dari dashboard dan mengirim manual.
- Begitu secrets diisi, tekan **"⚡ Proses Antrean Kiriman"** di halaman
  E-Ticket (atau tunggu cron) — kiriman gagal di-retry tanpa membuat tiket baru.

## 4. Keamanan & Audit

- Setiap kiriman dicatat: kanal, penerima, status, provider message ID,
  percobaan, waktu, dan pesan error yang aman (tanpa kredensial).
- Nomor WhatsApp peserta dinormalisasi server-side ke format `62xxxxxxxxxx`
  sebelum dikirim ke provider.
- `EMAIL_FROM` wajib domain yang terverifikasi provider — mencegah masuk spam.
