import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const body = z.object({ code: z.string().regex(/^[a-f0-9]{64}$/) });

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
    },
  });

/**
 * Redeems a one-time extension pairing code for the user's session.
 * The code is deleted before the tokens are returned, so it can never be replayed.
 */
export const Route = createFileRoute("/api/public/extension-pair")({
  server: {
    handlers: {
      OPTIONS: async () => json({ ok: true }),
      POST: async ({ request }) => {
        let parsed;
        try {
          parsed = body.parse(await request.json());
        } catch {
          return json({ error: "invalid_request" }, 400);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: row, error } = await supabaseAdmin
          .from("extension_pairings")
          .delete()
          .eq("code", parsed.code)
          .select("user_id, email, access_token, refresh_token, expires_at")
          .maybeSingle();

        if (error || !row) return json({ error: "invalid_code" }, 401);
        if (new Date(row.expires_at).getTime() < Date.now()) return json({ error: "expired_code" }, 401);

        return json({
          session: {
            access_token: row.access_token,
            refresh_token: row.refresh_token,
            user: { id: row.user_id, email: row.email },
          },
        });
      },
    },
  },
});
