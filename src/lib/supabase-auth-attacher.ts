import { createMiddleware } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";

/** Sends a fresh access token with every server function call (auto-refreshing if near expiry). */
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  let { data } = await supabase.auth.getSession();
  const expiresAtMs = (data.session?.expires_at ?? 0) * 1000;
  if (!data.session?.access_token || (expiresAtMs > 0 && expiresAtMs < Date.now() + 60_000)) {
    const refreshed = await supabase.auth.refreshSession().catch(() => ({ data: { session: null } }));
    if (refreshed.data?.session) {
      data = refreshed.data;
    }
  }
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});
