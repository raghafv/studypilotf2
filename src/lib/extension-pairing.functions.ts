import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const input = z.object({
  refresh_token: z.string().min(10).max(4096),
});

/**
 * Creates a short-lived, single-use pairing code for the browser extension.
 * The raw session tokens never leave the server/extension channel; the page only
 * ever sees (and postMessages) the opaque code.
 */
export const createPairingCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const code = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
    const expiresAt = new Date(Date.now() + 60_000).toISOString();

    // drop any stale codes for this user, plus globally expired ones
    await supabaseAdmin.from("extension_pairings").delete().eq("user_id", context.userId);
    await supabaseAdmin.from("extension_pairings").delete().lt("expires_at", new Date().toISOString());

    const { error } = await supabaseAdmin.from("extension_pairings").insert({
      code,
      user_id: context.userId,
      access_token: context.claims ? (context as { accessToken?: string }).accessToken ?? "" : "",
      refresh_token: data.refresh_token,
      email: (context.claims as { email?: string } | null)?.email ?? null,
      expires_at: expiresAt,
    });
    if (error) throw new Error("Could not start the extension hand-off.");

    return { code, expiresAt };
  });
