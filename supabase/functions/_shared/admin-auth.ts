import { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, publicClient } from "../_shared/supabase.ts";

export interface AdminContext {
  admin: SupabaseClient;
  adminUserId: string;
  adminEmail: string;
}

/**
 * Memverifikasi bahwa permintaan membawa JWT sesi yang sah DAN pengguna
 * tersebut terdaftar di tabel privat admin_users. Dipanggil oleh semua Edge
 * Function admin — otorisasi selalu divalidasi server-side.
 */
export async function requireAdmin(req: Request): Promise<AdminContext | null> {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const pub = publicClient();
  const { data: userData, error: userError } = await pub.auth.getUser(token);
  if (userError || !userData?.user) return null;

  const admin = adminClient();
  const { data: adminRow, error: adminError } = await admin
    .from("admin_users")
    .select("user_id, email")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (adminError || !adminRow) return null;

  return {
    admin,
    adminUserId: adminRow.user_id as string,
    adminEmail: (adminRow.email || userData.user.email || "admin") as string,
  };
}

export async function logActivity(
  admin: SupabaseClient,
  adminEmail: string,
  action: string,
  targetRegistrationId: string | null,
  details: Record<string, unknown> | null,
): Promise<void> {
  await admin.from("admin_activity_logs").insert({
    admin_email: adminEmail,
    action,
    target_registration_id: targetRegistrationId,
    details: details || null,
  });
}
