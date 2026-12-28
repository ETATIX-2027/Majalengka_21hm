export const EVENT = {
  name: "MAJALENGKA HALF MARATHON 21.1",
  date: "Minggu, 18 Juli 2027",
  location: "Majalengka Kota",
  siteName: "DitiketinAja",
};

export function verifyUrlFor(qrToken: string): string {
  const base = Deno.env.get("VERIFY_BASE_URL");
  if (base) return `${base.replace(/\/$/, "")}?t=${qrToken}`;
  const url = Deno.env.get("SUPABASE_URL")!;
  return `${url}/functions/v1/verify-ticket?t=${qrToken}`;
}
