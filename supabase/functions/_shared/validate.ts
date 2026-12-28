export interface RegistrationInput {
  category: string;
  full_name: string;
  birth_place: string;
  birth_date: string;
  gender: string;
  id_type: string;
  id_number: string;
  whatsapp: string;
  email: string;
  address: string;
  bib_name: string;
  jersey_size: string;
  emergency_name: string;
  emergency_phone: string;
}

const GENDERS = ["Laki-laki", "Perempuan"];
const ID_TYPES = ["KTP", "Paspor", "SIM", "Kartu Pelajar"];
const JERSEY_SIZES = ["S", "M", "L", "XL", "XXL"];
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const ID_NUMBER_RE = /^[A-Za-z0-9]{5,25}$/;
const BIB_RE = /^[A-Za-z0-9 .'\-]{2,15}$/;

/** Normalisasi nomor telepon Indonesia → format 62xxxxxxxxxx. */
export function normalizePhone(raw: string): string | null {
  const digits = String(raw || "").replace(/[^0-9+]/g, "");
  let n = digits.replace(/^\+/, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  if (!/^62[0-9]{8,14}$/.test(n)) return null;
  return n;
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function validateRegistration(input: Record<string, unknown>): {
  data?: RegistrationInput;
  error?: string;
} {
  const category = sanitizeText(input.category, 60);
  const full_name = sanitizeText(input.full_name, 100);
  const birth_place = sanitizeText(input.birth_place, 60);
  const birth_date = String(input.birth_date || "").trim();
  const gender = sanitizeText(input.gender, 20);
  const id_type = sanitizeText(input.id_type, 20);
  const id_number = sanitizeText(input.id_number, 25).toUpperCase();
  const email = sanitizeText(input.email, 100).toLowerCase();
  const address = String(input.address || "").trim().slice(0, 300);
  const bib_name = sanitizeText(input.bib_name, 15).toUpperCase();
  const jersey_size = sanitizeText(input.jersey_size, 5).toUpperCase();
  const emergency_name = sanitizeText(input.emergency_name, 100);
  const whatsapp = normalizePhone(String(input.whatsapp || ""));
  const emergency_phone = normalizePhone(String(input.emergency_phone || ""));

  if (!category) return { error: "Kategori lomba wajib dipilih." };
  if (full_name.length < 3) return { error: "Nama lengkap minimal 3 karakter." };
  if (birth_place.length < 2) return { error: "Tempat lahir tidak valid." };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth_date)) {
    return { error: "Tanggal lahir tidak valid." };
  }
  const d = new Date(birth_date + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d >= new Date()) {
    return { error: "Tanggal lahir harus berupa tanggal lampau yang valid." };
  }

  if (!GENDERS.includes(gender)) return { error: "Jenis kelamin tidak valid." };
  if (!ID_TYPES.includes(id_type)) return { error: "Jenis identitas tidak valid." };
  if (!ID_NUMBER_RE.test(id_number)) {
    return { error: "Nomor identitas harus 5–25 karakter huruf/angka." };
  }
  if (!whatsapp) return { error: "Nomor WhatsApp tidak valid (contoh: 081234567890)." };
  if (!EMAIL_RE.test(email)) return { error: "Alamat email tidak valid." };
  if (address.length < 10) return { error: "Alamat lengkap minimal 10 karakter." };
  if (!BIB_RE.test(bib_name)) {
    return { error: "Nama BIB 2–15 karakter (huruf, angka, spasi, titik, apostrof, tanda hubung)." };
  }
  if (!JERSEY_SIZES.includes(jersey_size)) return { error: "Ukuran jersey tidak valid." };
  if (emergency_name.length < 3) return { error: "Nama kontak darurat tidak valid." };
  if (!emergency_phone) return { error: "Nomor kontak darurat tidak valid." };

  return {
    data: {
      category, full_name, birth_place, birth_date, gender, id_type,
      id_number, whatsapp, email, address, bib_name, jersey_size,
      emergency_name, emergency_phone,
    },
  };
}

/** Hash token akses/upload dengan SHA-256 (tidak pernah simpan token polos). */
export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Token acak aman secara kriptografis (64 karakter hex). */
export function secureToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
