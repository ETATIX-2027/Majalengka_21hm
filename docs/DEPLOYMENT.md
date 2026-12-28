# Deployment ke GitHub + Vercel — MAJALENGKA HALF MARATHON 21.1

Website ini adalah **situs statis** (HTML/CSS/JS murni) — tidak perlu build
step. Vercel cukup menyajikan folder. Backend berjalan di Supabase
(database + auth + storage + edge functions), bukan di Vercel.

---

## 1. Struktur yang Di-deploy

```
Majalengka/
├── index.html, form.html, success.html   ← halaman utama (root domain)
├── pages/                                 ← 13 halaman situs
├── admin/                                 ← dashboard admin (login.html dst.)
├── css/, js/, assets/, config/            ← aset & konfigurasi publik
├── supabase/                              ← TIDAK dipakai Vercel, tapi
│   ├── migrations/                           aman di-commit (tanpa secret)
│   └── functions/
├── docs/                                  ← dokumentasi
├── .env.example, .gitignore, vercel.json, README.md
```

## 2. Push ke GitHub

```bash
cd Majalengka
git init
git add .
git commit -m "MAJALENGKA HALF MARATHON 21.1 — situs + integrasi Supabase"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO-ANDA.git
git push -u origin main
```

Yang TIDAK ikut ter-commit (sudah di-block `.gitignore`):
- `.env` (rahasia lokal Anda)
- `node_modules/`

Yang AMAN di-commit:
- `config/config.js` — hanya berisi **publishable key** (memang publik,
  dilindungi RLS)
- `supabase/migrations/*.sql` — skema database (bukan rahasia)
- `supabase/functions/**` — kode Edge Functions; secret diambil dari
  environment Supabase saat runtime, bukan dari kode

## 3. Deploy ke Vercel

### Cara cepat (dashboard)

1. Buka [vercel.com](https://vercel.com) → **Add New… → Project**.
2. Import repositori GitHub Anda.
3. Framework Preset: **Other** (situs statis, tanpa build).
   - Build Command: *(kosong)*
   - Output Directory: *(kosong / root)*
4. **Deploy**.

### Cara CLI

```bash
npm i -g vercel
cd Majalengka
vercel          # preview
vercel --prod   # produksi
```

## 4. Environment Variables di Vercel

Situs ini **tidak memerlukan** environment variable Vercel — konfigurasi
Supabase publik sudah tertanam di `config/config.js`.

Bila Anda ingin memindahkan konfigurasi ke environment (opsional), set di
Vercel → Settings → Environment Variables:

| Nama | Nilai | Sifat |
|---|---|---|
| `SUPABASE_URL` | `https://vxpeicwcyyfrrsfkdclp.supabase.co` | publik |
| `SUPABASE_ANON_KEY` | `sb_publishable_...` | publik |

> JANGAN pernah menaruh `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`,
> atau `WHATSAPP_API_TOKEN` di Vercel — semua secret server hanya di
> Supabase (lihat `docs/SUPABASE_SETUP.md` langkah 5).

## 5. Setelah Deploy

1. Buka `https://domain-anda.vercel.app/` — halaman event tampil normal.
2. Uji: `form.html?category=10K%20Open` → daftar → sukses → status PENDING.
3. Login admin: `https://domain-anda.vercel.app/admin/login.html`.
4. (Disarankan) Custom domain: Vercel → Settings → Domains.

## 6. Checklist Produksi

- [ ] Migrasi SQL sudah dijalankan (SUPABASE_SETUP.md #1)
- [ ] Akun admin dibuat + UID terdaftar di `admin_users` (#2–3)
- [ ] 9 Edge Functions sudah dideploy (#4)
- [ ] Secrets email/WhatsApp sudah di-set (#5) — opsional tapi disarankan
- [ ] Situs ter-deploy ke Vercel
- [ ] Uji pendaftaran end-to-end dari domain produksi
- [ ] Uji login admin + konfirmasi pembayaran + unduh PDF e-ticket
- [ ] Pindai QR PDF → respons `{"valid":true,...}`
- [ ] (Opsional) Cron dispatch-deliveries aktif
