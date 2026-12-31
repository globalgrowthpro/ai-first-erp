import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

try {
  const dns = await import("node:dns");
  dns.setDefaultResultOrder("ipv4first");
} catch {}

/**
 * Admin-only: creates (or updates the password of) a real sign-in account.
 * Returns the auth user id so profile / role / page rows can be linked to it.
 */
export const upsertAuthAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { email: string; password?: string | undefined; nameAr?: string | undefined; nameEn?: string | undefined }) => {
    const email = String(input.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Invalid email");
    if (input.password && input.password.length < 6) throw new Error("Password too short");
    return { ...input, email };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let isAdmin = false;
    try {
      const { data: rpcAdmin } = await context.supabase.rpc("is_admin");
      if (rpcAdmin === true) isAdmin = true;
    } catch {}

    // Reliable fallback using verified context.userId directly against user_roles
    if (!isAdmin && context.userId) {
      const { data: roleRows } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId);
      if (Array.isArray(roleRows) && roleRows.some((r: any) => {
        const rk = String(r.role).toLowerCase();
        return rk === "admin" || rk === "superadmin";
      })) {
        isAdmin = true;
      }
    }

    if (!isAdmin) {
      console.error("[upsertAuthAccount] Forbidden for userId:", context.userId);
      throw new Error("Forbidden");
    }

    // 1. Fast direct lookup via public.profiles (avoids GoTrue listUsers scanning NULL token columns in auth.users)
    let existingId: string | null = null;
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("email", data.email)
      .maybeSingle();
    if (prof?.id) existingId = prof.id;

    // 2. Fallback to auth.admin.listUsers only if not found in profiles
    if (!existingId) {
      for (let page = 1; page <= 10 && !existingId; page++) {
        const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
        if (error) {
          if (error.message === "Database error finding users") {
            console.warn("[upsertAuthAccount] listUsers hit malformed auth.users row; falling back to createUser");
            break;
          }
          throw new Error(error.message);
        }
        const hit = list.users.find((u) => (u.email || "").toLowerCase() === data.email);
        if (hit) existingId = hit.id;
        if (list.users.length < 200) break;
      }
    }

    if (existingId) {
      if (data.password) {
        const { error } = await supabaseAdmin.auth.admin.updateUserById(existingId, {
          password: data.password,
        });
        if (error) throw new Error(error.message);
      }
      return { userId: existingId, created: false };
    }

    if (!data.password) throw new Error("Password required for new account");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name_ar: data.nameAr, full_name_en: data.nameEn },
    });
    if (error || !created.user) throw new Error(error?.message || "Create failed");
    return { userId: created.user.id, created: true };
  });
