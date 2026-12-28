# Panduan Setup Supabase — MAJALENGKA HALF MARATHON 21.1

Dokumen ini memandu Anda dari nol sampai backend siap produksi.
Urutan langkah harus diikuti berurutan.

> Proyek Supabase Anda sudah tersedia:
> URL: `https://vxpeicwcyyfrrsfkdclp.supabase.co`
> Kunci publik (publishable/anon) sudah tertanam di `config/config.js`.
> **Kunci service role TIDAK ada di repo ini dan tidak boleh ditulis di frontend.**

---

## 1. Jalankan Migrasi Database

1. Buka [Supabase Dashboard](https://supabase.com/dashboard) → pilih proyek Anda.
2. Menu **SQL Editor** → **New query**.
3. Salin seluruh isi `supabase/migrations/0001_init.sql` → tempel → **Run**.
4. Pastikan muncul `Success. No rows returned`.

Migrasi ini membuat:
- 7 tabel + 1 tabel kategori: `categories`, `registrations`, `payment_proofs`,
  `admin_users`, `tickets`, `ticket_deliveries`, `admin_settings`, `admin_activity_logs`
- Row Level Security untuk semua tabel (anon tidak bisa membaca data peserta)
- 2 bucket Storage privat: `payment-proofs`, `e-tickets` + kebijakannya
- Fungsi `is_admin()`, sequence nomor registrasi (`MHM27-00001`) & tiket (`TKT-MHM27-00001`)
- Data awal 6 kategori lomba (harga sesuai index.html)
- Data awal `admin_settings`

## 2. Buat Akun Admin (SATU akun)

1. Menu **Authentication** → **Users** → **Add user** → **Create new user**.
2. Isi email + kata sandi admin Anda (contoh: `panitia@domainanda.com`).
3. Centang **Auto Confirm User** (agar bisa langsung login tanpa verifikasi email).
4. **Create user**.
5. Salin **UID** user tersebut (kolom User UID).

## 3. Daftarkan UID ke Tabel Admin

Menu **SQL Editor** → jalankan (ganti nilai contoh):

```sql
insert into public.admin_users (user_id, email, note)
values ('<UID-ADMIN-DARI-LANGKAH-2>', 'panitia@domainanda.com', 'admin utama');
```

> Tanpa langkah ini, login akan selalu ditolak dengan
> "Akun ini tidak memiliki hak akses admin." — otorisasi dibaca dari tabel ini
> oleh fungsi `is_admin()` di server, bukan dari klaim browser.

Mengganti email admin? Cukup ubah di **Authentication → Users** (role admin tetap
melekat pada UID yang sama), lalu perbarui baris di `admin_users` bila ingin
riwayat log memakai email baru.

## 4. Deploy Edge Functions

Prasyarat: [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)
terpasang, dan Anda login (`supabase login`) dengan akun pemilik proyek.

```bash
cd Majalengka
supabase link --project-ref vxpeicwcyyfrrsfkdclp

supabase functions deploy create-registration
supabase functions deploy attach-proof
supabase functions deploy get-registration
supabase functions deploy verify-ticket
supabase functions deploy admin-confirm-payment
supabase functions deploy admin-reject-payment
supabase functions deploy admin-update-settings
supabase functions deploy resend-ticket
supabase functions deploy dispatch-deliveries
```

Atau sekaligus:

```bash
supabase functions deploy
```

## 5. Set Secrets Edge Functions

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY`
otomatis tersedia di Edge Functions — tidak perlu di-set manual.

Yang perlu Anda isi (agar email/WhatsApp benar-benar terkirim):

```bash
supabase secrets set RESEND_API_KEY=re_xxxxxxxxxxxx
supabase secrets set EMAIL_FROM="Majalengka Half Marathon <no-reply@domainanda.com>"
supabase secrets set WHATSAPP_API_URL="https://graph.facebook.com/v20.0/<PHONE_NUMBER_ID>/messages"
supabase secrets set WHATSAPP_API_TOKEN=EAAAxxxxxxxxxxxx
```

Detail lengkap: baca `docs/EMAIL_WHATSAPP.md`.

> Bila secrets belum diisi, sistem TETAP berjalan (pendaftaran, verifikasi,
> tiket, PDF) — hanya pengiriman email/WhatsApp yang tercatat **failed** dengan
> pesan "belum dikonfigurasi". Tidak ada simulasi sukses palsu.

## 6. Verifikasi Instalasi

- Buka `form.html?category=10K%20Open` dari situs → isi form → unggah bukti →
  submit → halaman success menampilkan No. Registrasi `MHM27-xxxxx` berstatus
  **PENDING**.
- Cek **Table Editor → registrations**: baris baru harus muncul.
- Cek **Storage → payment-proofs**: berkas bukti ada di folder `<uuid-registrasi>`.
- Login `admin/login.html` → verifikasi → konfirmasi → cek **e-tickets** bucket
  berisi `TKT-MHM27-00001.pdf`.
- Buka PDF → pindai QR → browser menampilkan JSON `{"valid":true,...}`.

## 7. Cron Pengiriman (opsional, disarankan)

Agar antrean email/WhatsApp terkirim otomatis (tanpa menekan tombol
"Proses Antrean"), jadwalkan pemanggilan `dispatch-deliveries`:

Menu **Database → Cron** (atau SQL Editor) — contoh tiap 5 menit memakai
pg_cron + pg_net:

```sql
select cron.schedule(
  'dispatch-ticket-deliveries',
  '*/5 * * * *',
  $$
  select net.http_post(
    url    := 'https://vxpeicwcyyfrrsfkdclp.supabase.co/functions/v1/dispatch-deliveries',
    headers:= jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role'),
      'Content-Type', 'application/json'
    ),
    body   := '{"limit": 50}'::jsonb
  );
  $$
);
```

> Catatan: contoh di atas memakai Vault. Alternatif paling sederhana —
> simpan service role key sebagai secret bernama `service_role` via
> `select vault.create_secret('<SERVICE_ROLE_KEY_ANDA>', 'service_role');`
> atau gunakan layanan cron eksternal (cron-job.org, GitHub Actions) yang
> memanggil endpoint dengan header `Authorization: Bearer <service_role_key>`.

## 8. Keamanan yang Berlaku Otomatis

| Proteksi | Mekanisme |
|---|---|
| Data peserta tak terbaca publik | RLS: tanpa policy SELECT untuk anon |
| Peserta tak bisa ubah status/buat tiket | Semua mutasi hanya via Edge Function (service role) |
| Bukti pembayaran privat | Bucket privat + policy upload hanya ke folder UUID registrasi sah |
| E-Ticket privat | Bucket privat; unduh via signed URL admin |
| Nomor identitas dobel | UNIQUE constraint + pengecekan di `create-registration` |
| Tiket dobel | `tickets.registration_id` UNIQUE + transisi atomik status |
| QR palsu | Token 64-hex acak dari database, diverifikasi server |
| Admin palsu | `requireAdmin()` memeriksa JWT + tabel `admin_users` di setiap aksi |
| Spam pendaftaran | Maks 5 pendaftaran/email/jam |
