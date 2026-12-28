-- ============================================================================
-- MAJALENGKA HALF MARATHON 21.1 (2027) — SUPABASE MIGRATION 0001
-- Jalankan SELURUH file ini di Supabase Dashboard → SQL Editor → New query.
-- Idempotent: aman dijalankan berulang.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. SEQUENCE NOMOR REGISTRASI & TIKET
-- ----------------------------------------------------------------------------
create sequence if not exists registration_number_seq start 1;
create sequence if not exists ticket_number_seq start 1;

-- ----------------------------------------------------------------------------
-- 1. TABEL KATEGORI LOMBA (sumber kebenaran harga — klien tidak bisa memanipulasi)
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null unique,
  price_idr   integer not null check (price_idr > 0),
  distance_km text,
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

insert into public.categories (slug, name, price_idr, distance_km, sort_order) values
  ('5k-student-category',    '5K Student Category',       150000, '5 KM',  1),
  ('5k-fun-run',             '5K Fun Run',                200000, '5 KM',  2),
  ('10k-open',               '10K Open',                  250000, '10 KM', 3),
  ('10k-master',             '10K Master',                250000, '10 KM', 4),
  ('half-marathon-open',     'Half Marathon Open',        350000, '21,1 KM', 5),
  ('half-marathon-master',   'Half Marathon Master',      350000, '21,1 KM', 6)
on conflict (slug) do update
  set name = excluded.name, price_idr = excluded.price_idr,
      distance_km = excluded.distance_km, is_active = true,
      sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- 2. TABEL REGISTRATIONS
--    - id_number UNIQUE global  → mencegah pendaftaran ganda satu dokumen
--    - access_token_hash       → token akses peserta (polos dikirim SEKALI
--                                saat pendaftaran; hanya hash yang disimpan)
--    - upload_token_*          → token sekali-pakai untuk upload bukti bayar
-- ----------------------------------------------------------------------------
create table if not exists public.registrations (
  id                     uuid primary key default gen_random_uuid(),
  registration_number    text unique,
  category_id            uuid not null references public.categories (id),
  price_idr              integer not null check (price_idr > 0),
  full_name              text not null check (char_length(btrim(full_name)) between 3 and 100),
  birth_place            text not null check (char_length(btrim(birth_place)) between 2 and 60),
  birth_date             date not null check (birth_date < current_date),
  gender                 text not null check (gender in ('Laki-laki','Perempuan')),
  id_type                text not null check (id_type in ('KTP','Paspor','SIM','Kartu Pelajar')),
  id_number              text not null check (char_length(btrim(id_number)) between 5 and 25),
  whatsapp               text not null check (whatsapp ~ '^62[0-9]{8,14}$'),
  email                  text not null check (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  address                text not null check (char_length(btrim(address)) between 10 and 300),
  bib_name               text not null check (char_length(btrim(bib_name)) between 2 and 15),
  jersey_size            text not null check (jersey_size in ('S','M','L','XL','XXL')),
  emergency_name         text not null check (char_length(btrim(emergency_name)) between 3 and 100),
  emergency_phone        text not null check (emergency_phone ~ '^62[0-9]{8,14}$'),
  status                 text not null default 'pending'
                           check (status in ('pending','confirmed','rejected')),
  rejection_reason       text,
  confirmed_at           timestamptz,
  rejected_at            timestamptz,
  reviewed_by            uuid references auth.users (id),
  access_token_hash      text,
  upload_token_hash      text,
  upload_token_expires_at timestamptz,
  proof_uploaded_at      timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint registrations_id_number_key unique (id_number)
);

create index if not exists registrations_status_idx      on public.registrations (status);
create index if not exists registrations_created_at_idx  on public.registrations (created_at desc);
create index if not exists registrations_email_idx       on public.registrations (email);
create index if not exists registrations_category_idx    on public.registrations (category_id);

-- Trigger: nomor registrasi otomatis MHM27-00001, dst.
create or replace function public.set_registration_number()
returns trigger
language plpgsql
as $$
begin
  if new.registration_number is null then
    new.registration_number := 'MHM27-' || lpad(nextval('registration_number_seq')::text, 5, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_registration_number on public.registrations;
create trigger trg_set_registration_number
  before insert on public.registrations
  for each row execute function public.set_registration_number();

-- Trigger: updated_at otomatis
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_touch_registrations on public.registrations;
create trigger trg_touch_registrations
  before update on public.registrations
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 3. TABEL PAYMENT_PROOFS (1 bukti per registrasi)
-- ----------------------------------------------------------------------------
create table if not exists public.payment_proofs (
  id               uuid primary key default gen_random_uuid(),
  registration_id  uuid not null unique references public.registrations (id) on delete cascade,
  file_path        text not null,
  file_name        text not null,
  file_size        integer not null check (file_size > 0),
  mime_type        text not null,
  uploaded_at      timestamptz not null default now()
);

create index if not exists payment_proofs_registration_idx on public.payment_proofs (registration_id);

-- ----------------------------------------------------------------------------
-- 4. TABEL ADMIN_USERS (otorisasi admin — TIDAK ada kebijakan klien;
--    hanya diisi lewat SQL Dashboard oleh pemilik proyek)
-- ----------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  created_at  timestamptz not null default now(),
  note        text
);

-- ----------------------------------------------------------------------------
-- 5. TABEL TICKETS (1 tiket per registrasi — registration_id UNIQUE)
--    qr_token 64-hex dibuat database, tidak bisa ditebak/dimanipulasi klien
-- ----------------------------------------------------------------------------
create table if not exists public.tickets (
  id               uuid primary key default gen_random_uuid(),
  ticket_number    text unique,
  registration_id  uuid not null unique references public.registrations (id),
  qr_token         text not null unique default encode(gen_random_bytes(32), 'hex'),
  pdf_path         text,
  issued_at        timestamptz not null default now(),
  issued_by        uuid references auth.users (id)
);

create index if not exists tickets_registration_idx on public.tickets (registration_id);

create or replace function public.set_ticket_number()
returns trigger
language plpgsql
as $$
begin
  if new.ticket_number is null then
    new.ticket_number := 'TKT-MHM27-' || lpad(nextval('ticket_number_seq')::text, 5, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_ticket_number on public.tickets;
create trigger trg_set_ticket_number
  before insert on public.tickets
  for each row execute function public.set_ticket_number();

-- ----------------------------------------------------------------------------
-- 6. TABEL TICKET_DELIVERIES (antrean & riwayat pengiriman email/whatsapp)
-- ----------------------------------------------------------------------------
create table if not exists public.ticket_deliveries (
  id                  uuid primary key default gen_random_uuid(),
  ticket_id           uuid not null references public.tickets (id) on delete cascade,
  channel             text not null check (channel in ('email','whatsapp')),
  recipient           text not null,
  status              text not null default 'queued'
                        check (status in ('queued','sent','failed')),
  provider_message_id text,
  error_message       text,
  attempts            integer not null default 0,
  sent_at             timestamptz,
  created_at          timestamptz not null default now()
);

create index if not exists ticket_deliveries_status_idx on public.ticket_deliveries (status);
create index if not exists ticket_deliveries_ticket_idx on public.ticket_deliveries (ticket_id);

-- ----------------------------------------------------------------------------
-- 7. TABEL ADMIN_SETTINGS (pengaturan runtime, mis. email notifikasi admin)
-- ----------------------------------------------------------------------------
create table if not exists public.admin_settings (
  key         text primary key,
  value       text not null,
  updated_at  timestamptz not null default now()
);

insert into public.admin_settings (key, value) values
  ('admin_notification_email', ''),
  ('notify_new_registration', 'true')
on conflict (key) do nothing;

-- ----------------------------------------------------------------------------
-- 8. TABEL ADMIN_ACTIVITY_LOGS (audit jejak seluruh tindakan admin)
-- ----------------------------------------------------------------------------
create table if not exists public.admin_activity_logs (
  id                      uuid primary key default gen_random_uuid(),
  admin_email             text not null,
  action                  text not null,
  target_registration_id  uuid references public.registrations (id),
  details                 jsonb,
  created_at              timestamptz not null default now()
);

create index if not exists admin_activity_logs_created_idx
  on public.admin_activity_logs (created_at desc);

-- ----------------------------------------------------------------------------
-- 9. FUNGSI is_admin() — otorisasi berbasis tabel privat, dipakai RLS.
--    SECURITY DEFINER + search_path terkunci (praktik aman Supabase).
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_admin() from anon;
grant execute on function public.is_admin() to authenticated;

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY
--     Prinsip: anon TIDAK punya akses data peserta sama sekali. Semua tulis
--     dilakukan Edge Function (service role, melewati RLS). Admin hanya baca.
-- ----------------------------------------------------------------------------
alter table public.categories          enable row level security;
alter table public.registrations       enable row level security;
alter table public.payment_proofs      enable row level security;
alter table public.admin_users         enable row level security;
alter table public.tickets             enable row level security;
alter table public.ticket_deliveries   enable row level security;
alter table public.admin_settings      enable row level security;
alter table public.admin_activity_logs enable row level security;

drop policy if exists "categories_public_read" on public.categories;
create policy "categories_public_read"
  on public.categories for select
  to anon, authenticated
  using (is_active);

drop policy if exists "registrations_admin_read" on public.registrations;
create policy "registrations_admin_read"
  on public.registrations for select
  to authenticated
  using (public.is_admin());

drop policy if exists "payment_proofs_admin_read" on public.payment_proofs;
create policy "payment_proofs_admin_read"
  on public.payment_proofs for select
  to authenticated
  using (public.is_admin());

drop policy if exists "tickets_admin_read" on public.tickets;
create policy "tickets_admin_read"
  on public.tickets for select
  to authenticated
  using (public.is_admin());

drop policy if exists "deliveries_admin_read" on public.ticket_deliveries;
create policy "deliveries_admin_read"
  on public.ticket_deliveries for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin_settings_read" on public.admin_settings;
create policy "admin_settings_read"
  on public.admin_settings for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin_logs_read" on public.admin_activity_logs;
create policy "admin_logs_read"
  on public.admin_activity_logs for select
  to authenticated
  using (public.is_admin());

-- admin_users: TANPA kebijakan → tidak bisa dibaca/ditulis klien mana pun.
-- Registrasi peserta, perubahan status, tiket, dan pengiriman HANYA lewat
-- Edge Function (service role key, tidak pernah terekspos ke browser).

-- ----------------------------------------------------------------------------
-- 11. STORAGE BUCKETS (PRIVATE) + KEBIJAKAN
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('e-tickets', 'e-tickets', false)
on conflict (id) do nothing;

-- Anon boleh MENGUNGGAH bukti pembayaran HANYA ke folder = UUID registrasi
-- yang benar-benar ada dan belum memiliki bukti. UUID tidak bisa ditebak.
drop policy if exists "anon_upload_payment_proof" on storage.objects;
create policy "anon_upload_payment_proof"
  on storage.objects for insert
  to anon
  with check (
    bucket_id = 'payment-proofs'
    and exists (
      select 1 from public.registrations r
      where r.id::text = (storage.foldername(name))[1]
        and r.proof_uploaded_at is null
    )
  );

-- Admin boleh MEMBACA bukti pembayaran (untuk preview via signed URL).
drop policy if exists "admin_read_payment_proofs" on storage.objects;
create policy "admin_read_payment_proofs"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'payment-proofs' and public.is_admin());

-- Admin boleh MEMBACA PDF e-ticket (unduh via signed URL).
drop policy if exists "admin_read_e_tickets" on storage.objects;
create policy "admin_read_e_tickets"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'e-tickets' and public.is_admin());

-- Tidak ada kebijakan SELECT untuk anon pada kedua bucket → bukti pembayaran
-- dan e-ticket peserta lain TIDAK bisa diakses publik.

-- ----------------------------------------------------------------------------
-- 12. SELESAI — langkah berikutnya (lihat docs/SUPABASE_SETUP.md):
--     a) Buat 1 akun admin di Authentication → Users (auto-confirm).
--     b) Jalankan: insert into admin_users (user_id, email) values
--        ('<UID-ADMIN>', '<email-admin>');
-- ============================================================================
