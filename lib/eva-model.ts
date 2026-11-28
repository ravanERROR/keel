import "server-only";

export async function modelNote(prompt: string) {
  const key = process.env.EVA_API_KEY;
  if (!key) return null;
  const base = (process.env.EVA_API_BASE || "https://api.openai.com/v1").replace(/\/$/, "");
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.EVA_MODEL || "gpt-4o-mini",
        messages: [
          {
            role: "user",
            content: `${prompt} Reply in one sentence. Do not suggest emailing the candidate.`,
          },
        ],
        max_tokens: 80,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = json.choices?.[0]?.message?.content;
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch {
    return null;
  }
}
