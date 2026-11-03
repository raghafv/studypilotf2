import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type RosterUser = {
  id: string;
  email: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  verified: boolean;
  provider: string;
};

export const listRoster = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RosterUser[]> => {
    const { data: role } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const out: RosterUser[] = [];
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error("Could not load users");
      for (const u of data.users) {
        out.push({
          id: u.id,
          email: u.email ?? null,
          createdAt: u.created_at,
          lastSignInAt: u.last_sign_in_at ?? null,
          verified: !!u.email_confirmed_at,
          provider: String(u.app_metadata?.provider ?? "email"),
        });
      }
      if (data.users.length < 200) break;
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });
