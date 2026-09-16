const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const GROQ = "https://api.groq.com/openai/v1/chat/completions";

export type ChatMessage = {
  role: "system" | "user";
  content: string | Array<Record<string, unknown>>;
};

export async function chat(messages: ChatMessage[], model = "google/gemini-2.5-flash"): Promise<string> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI is not configured for this project.");

  const response = await fetch(GATEWAY, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages }),
  });

  if (!response.ok) {
    const body = await response.text();
    if (response.status === 429) throw new Error("AI rate limit reached — try again in a minute.");
    if (response.status === 402) throw new Error("AI credits exhausted for this workspace.");
    console.error(`AI gateway failed [${response.status}]: ${body}`);
    throw new Error(`AI request failed [${response.status}]`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return payload.choices?.[0]?.message?.content ?? "";
}

/**
 * Text-only reasoning runs on Groq. Vision stays on the Lovable gateway (`chat`).
 * Falls back to the gateway if Groq is unavailable.
 */
export async function chatText(
  messages: ChatMessage[],
  model = "llama-3.3-70b-versatile",
  maxTokens = 8000,
): Promise<string> {
  const groqKey = process.env["GROQ_API_KEY"];
  if (!groqKey) return chat(messages);

  const response = await fetch(GROQ, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${groqKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.3,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    console.error(`Groq failed [${response.status}]: ${body}`);
    if (response.status === 429) throw new Error("AI rate limit reached — try again in a minute.");
    return chat(messages);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return payload.choices?.[0]?.message?.content ?? "";
}

export function parseJson<T>(raw: string, fallback: T): T {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced?.[1] ?? raw).trim();
  const start = candidate.search(/[[{]/);
  if (start === -1) return fallback;
  const end = Math.max(candidate.lastIndexOf("]"), candidate.lastIndexOf("}"));
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return fallback;
  }
}