import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { chatText } from "@/lib/ai.server";

/**
 * Doubt Snipper: the extension sends highlighted text plus the student's
 * session token. We verify the token, then return a short explanation,
 * a memory hook and two quiz questions.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const Body = z.object({
  text: z.string().trim().min(2).max(2000),
  page: z.string().max(300).optional(),
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

export const Route = createFileRoute("/api/public/explain")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!token) return json({ error: "Sign in to the extension first." }, 401);
        const url = process.env["SUPABASE_URL"];
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
        const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key!, Authorization: `Bearer ${token}` } });
        if (!who.ok) return json({ error: "Your session expired. Open the extension and sign in again." }, 401);

        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Highlight some text first." }, 400);

        try {
          const raw = await chatText([
            {
              role: "system",
              content:
                'You are a concise tutor for Indian students (JEE/NEET/boards). Reply ONLY with JSON: {"title": short topic name, "explain": plain explanation under 90 words, "hook": one memorable mnemonic or analogy under 25 words, "quiz": [{"q": question, "a": short answer}, {"q": question, "a": short answer}]}.',
            },
            { role: "user", content: `Page: ${parsed.data.page ?? "unknown"}\nHighlighted text:\n${parsed.data.text}` },
          ], undefined, 900);
          const match = raw.match(/\{[\s\S]*\}/);
          const data = JSON.parse(match ? match[0] : raw);
          return json({
            title: String(data.title ?? "Explanation").slice(0, 80),
            explain: String(data.explain ?? ""),
            hook: String(data.hook ?? ""),
            quiz: Array.isArray(data.quiz) ? data.quiz.slice(0, 3).map((x: { q?: unknown; a?: unknown }) => ({ q: String(x.q ?? ""), a: String(x.a ?? "") })) : [],
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : "AI is unavailable right now.";
          return json({ error: message.includes("credits") || message.includes("rate") ? message : "Couldn't explain that right now. Try again in a moment." }, 502);
        }
      },
    },
  },
});
