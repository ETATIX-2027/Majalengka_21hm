# Edge Functions — Referensi Teknis

Seluruh kode berada di `supabase/functions/`. Runtime: Deno (standar Supabase).
Deploy: `supabase functions deploy <nama>` (lihat SUPABASE_SETUP.md).

## Ringkasan

| Fungsi | Akses | Fungsi |
|---|---|---|
| `create-registration` | Publik (POST) | Validasi + simpan pendaftaran, terbitkan token akses & token unggah |
| `attach-proof` | Publik + token unggah | Validasi berkas di storage, catat `payment_proofs`, hanguskan token |
| `get-registration` | Publik + token akses | Data pendaftaran milik pemegang token (untuk success.html) |
| `verify-ticket` | Publik (GET `?t=`) | Validasi QR e-ticket untuk panitia check-in |
| `admin-confirm-payment` | Admin (JWT) | Konfirmasi atomik + terbitkan tiket + PDF + antrean kirim |
| `admin-reject-payment` | Admin (JWT) | Tolak + alasan + email peserta + log |
| `admin-update-settings` | Admin (JWT) | Simpan admin_settings yang diizinkan |
| `resend-ticket` | Admin (JWT) | Antre ulang pengiriman tiket (tanpa tiket baru) |
| `dispatch-deliveries` | Admin (JWT) / cron | Proses antrean email & WhatsApp |

## Modul bersama (`_shared/`)

| File | Isi |
|---|---|
| `cors.ts` | Header CORS + helper JSON |
| `supabase.ts` | Klien service-role & publik |
| `admin-auth.ts` | `requireAdmin()` — verifikasi JWT + tabel `admin_users`; `logActivity()` |
| `validate.ts` | Validasi/normalisasi input (telepon 62xxx, email, BIB, dll.), `sha256Hex`, `secureToken` |
| `notify.ts` | Pengiriman Resend + WhatsApp + template email/WA |
| `deliver.ts` | `processQueuedDeliveries()` — mesin antrean pengiriman |
| `ticket-pdf.ts` | Pembuatan PDF e-ticket (pdf-lib) + QR (qrcode) |
| `event.ts` | Konstanta event + URL verifikasi QR |

## Detail Alur

### Pendaftaran peserta (3 langkah)

```
form.html
  │ 1. POST create-registration {data diri+lomba}
  │    ← {registration_id, registration_number, access_token, upload_token}
  │ 2. POST {SUPABASE_URL}/storage/v1/object/payment-proofs/{reg_id}/{file}
  │    (anon key; kebijakan storage hanya izinkan folder UUID registrasi sah)
  │ 3. POST attach-proof {registration_id, upload_token}
  │    server memeriksa berkas benar-benar ada, ukuran ≤5MB, ekstensi sah
  └── redirect success.html?reg=<id>&key=<access_token>
```

- `upload_token` sekali pakai, kedaluwarsa 1 jam, disimpan sebagai hash.
- `access_token` (magic-link) disimpan sebagai hash — hanya dikirim sekali ke
  browser peserta yang baru mendaftar.

### Konfirmasi admin (idempoten)

```
admin klik "Konfirmasi"
  → POST admin-confirm-payment {registration_id}  (JWT admin)
  → requireAdmin(): JWT sah? UID ada di admin_users?
  → UPDATE registrations SET status='confirmed' WHERE id=? AND status='pending'
    (0 baris = sudah diproses → kembalikan tiket existing, TIDAK duplikat)
  → INSERT tickets (nomor & qr_token dari sequence/database)
  → buildTicketPdf() → upload e-tickets/{ticket_number}.pdf
  → INSERT ticket_deliveries (email + whatsapp, queued)
  → processQueuedDeliveries() best-effort
  → INSERT admin_activity_logs
```

Klik berkali-kali / dua admin bersamaan tetap menghasilkan SATU tiket
(guard atomik `WHERE status='pending'` + UNIQUE `tickets.registration_id`).

### Pengiriman email/WhatsApp

`processQueuedDeliveries()` hanya menandai `sent` bila provider mengembalikan
sukses; kegagalan tercatat di `error_message` dan bisa di-retry via tombol
dashboard atau `resend-ticket` — tanpa membuat tiket baru.

## Environment (secrets Supabase)

| Nama | Wajib? | Keterangan |
|---|---|---|
| `SUPABASE_URL` | otomatis | Diisi platform |
| `SUPABASE_ANON_KEY` | otomatis | Diisi platform |
| `SUPABASE_SERVICE_ROLE_KEY` | otomatis | Diisi platform — JANGAN pernah diekspos ke klien |
| `RESEND_API_KEY` | untuk email | API key Resend |
| `EMAIL_FROM` | untuk email | Alamat pengirim terverifikasi di Resend |
| `WHATSAPP_API_URL` | untuk WA | Endpoint provider (Cloud API/Fonnte/Wablas) |
| `WHATSAPP_API_TOKEN` | untuk WA | Token provider |
| `VERIFY_BASE_URL` | opsional | Base URL QR verifikasi kustom |

## Format Data Penting

- No. Registrasi: `MHM27-00001` (sequence PostgreSQL + trigger)
- No. Tiket: `TKT-MHM27-00001`
- `qr_token`: 64 karakter hex (`gen_random_bytes(32)`), isi QR =
  `{SUPABASE_URL}/functions/v1/verify-ticket?t={qr_token}`
- Nomor telepon di database selalu ternormalisasi `62xxxxxxxxxx`
