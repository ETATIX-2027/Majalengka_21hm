# Panduan Admin — Panel Panitia MAJALENGKA HALF MARATHON 21.1

## Mengakses Panel

1. Buka `admin/login.html` di situs Anda.
2. Masuk dengan email + kata sandi akun admin (dibuat di Supabase Dashboard,
   lihat `docs/SUPABASE_SETUP.md` #2–3).
3. Hanya akun yang UID-nya terdaftar di tabel `admin_users` yang diterima —
   akun Supabase lain otomatis ditolak dan di-logout.

## Halaman Dashboard

Statistik real-time: total pendaftar, menunggu verifikasi, terkonfirmasi,
ditolak, dan jumlah e-ticket terbit + daftar pendaftaran terbaru + ringkasan
peserta per kategori.

## Verifikasi Pembayaran (alur harian panitia)

1. Buka **Verifikasi Pembayaran** — semua pendaftar berstatus *pending*
   tampil sebagai kartu (urut terlama dulu).
2. Periksa identitas peserta (nama, kategori, nominal, BIB, jersey) dan
   **bukti pembayaran** (gambar langsung tampil; PDF terbuka di tab baru
   via tautan bertanda tangan sementara).
3. Putuskan:
   - **✓ Konfirmasi** — status jadi *confirmed*, sistem otomatis:
     menerbitkan nomor tiket unik (`TKT-MHM27-xxxxx`), membuat PDF e-ticket
     berisi QR token verifikasi, menyimpannya ke storage privat, lalu
     mengantrekan email + WhatsApp ke peserta. Klik ganda aman — tiket tidak
     akan dobel.
   - **✕ Tolak** — tulis alasan (min. 10 karakter). Status jadi *rejected*,
     alasan tersimpan, peserta diberi tahu via email (bila Resend aktif),
     dan tindakan tercatat di log aktivitas.
4. Setelah konfirmasi, unduh PDF dari halaman **E-Ticket** bila perlu kirim manual.

## Manajemen Pendaftar

- Pencarian: nama, no. registrasi, nomor identitas, email.
- Filter: status (pending/confirmed/rejected) dan kategori.
- Tombol **Detail** menampilkan seluruh data peserta + tombol
  **Lihat Bukti Pembayaran** (tautan privat sementara 1 jam).
- Paginasi 20 data per halaman.

## E-Ticket

- Daftar semua tiket + status pengiriman per kanal (Email / WhatsApp).
- **PDF** — unduh e-ticket (tautan unduh sementara).
- **Kirim ulang** — mengantre ulang email + WhatsApp; tidak membuat tiket baru.
- **Riwayat** — semua percobaan pengiriman + pesan errornya.
- **⚡ Proses Antrean Kiriman** — memaksa sistem memproses antrean (berguna
  setelah secrets email/WA baru diisi, atau untuk retry massal).

## Pengaturan

- Info akun + **ubah kata sandi** (langsung via Supabase Auth).
- **Email notifikasi pendaftaran baru** + aktif/nonaktif.
- **Log aktivitas admin**: siapa melakukan apa, kapan, dengan detail
  (nomor tiket, alasan penolakan, hasil pengiriman).

## Verifikasi QR Saat Event (check-in)

Panitia cukup memindai QR pada e-ticket peserta dengan kamera HP:
- QR berisi tautan `.../functions/v1/verify-ticket?t=<token>`.
- Respons JSON `{"valid":true, ticket_number, full_name, category}` berarti sah.
- `{"valid":false, reason}` berarti tidak valid / status bermasalah.
- Verifikasi murni server-side — mengubah isi browser/URL tidak memengaruhi hasil.

## Batasan & Catatan Jujur

- Email/WhatsApp hanya benar-benar terkirim setelah secrets provider diisi
  (`docs/EMAIL_WHATSAPP.md`). Sebelum itu status kirim tercatat **failed**
  dengan alasan jelas — tidak ada simulasi sukses.
- Data peserta tidak pernah bisa diubah dari dashboard (kebijakan integritas);
  koreksi data dilakukan lewat database oleh pemilik proyek.
