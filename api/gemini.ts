// Vercel serverless function: keeps the Gemini key on the server.
// Set GEMINI_API_KEY (no VITE_ prefix) in Vercel > Project > Settings > Environment Variables.

const MODEL = "gemini-2.5-flash";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const MAX_PARTS = 4;
const MAX_TEXT_CHARS = 30_000;
const MAX_IMAGE_BASE64_CHARS = 3_000_000; // about 2.2 MB of image data
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface Res {
  status(code: number): Res;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

function header(req: Req, name: string): string {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

function sameOrigin(req: Req): boolean {
  const origin = header(req, "origin");
  if (!origin) return true; // same-origin GETs and non-browser callers send no Origin
  try {
    return new URL(origin).host === header(req, "host");
  } catch {
    return false;
  }
}

function validParts(parts: unknown): parts is Array<Record<string, unknown>> {
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > MAX_PARTS) return false;
  return parts.every((p) => {
    if (!p || typeof p !== "object") return false;
    const part = p as Record<string, unknown>;
    if (typeof part.text === "string") return part.text.length <= MAX_TEXT_CHARS;
    const img = part.inlineData as Record<string, unknown> | undefined;
    return Boolean(
      img &&
        typeof img.mimeType === "string" &&
        ALLOWED_IMAGE_TYPES.has(img.mimeType) &&
        typeof img.data === "string" &&
        img.data.length <= MAX_IMAGE_BASE64_CHARS
    );
  });
}

export default async function handler(req: Req, res: Res) {
  res.setHeader("Cache-Control", "no-store");
  const apiKey = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.GEMINI_API_KEY;

  // Health check used by the app to show "AI active" without exposing the key.
  if (req.method === "GET") {
    return res.status(200).json({ ok: Boolean(apiKey) });
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!sameOrigin(req)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  if (!apiKey) {
    return res.status(503).json({ error: "NO_API_KEY" });
  }

  const body = (req.body ?? {}) as { parts?: unknown; temperature?: unknown };
  if (!validParts(body.parts)) {
    return res.status(400).json({ error: "Invalid request" });
  }
  const temperature =
    typeof body.temperature === "number" ? Math.min(1, Math.max(0, body.temperature)) : 0.3;

  try {
    const upstream = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: body.parts }],
        generationConfig: { temperature, responseMimeType: "application/json" },
      }),
    });

    if (!upstream.ok) {
      // Log details server-side only; do not forward upstream error text to the browser.
      console.error("Gemini upstream error", upstream.status, await upstream.text());
      return res.status(502).json({ error: "Upstream AI error" });
    }

    const data = await upstream.json();
    const text: unknown = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string" || !text) {
      return res.status(502).json({ error: "Empty AI response" });
    }
    return res.status(200).json({ text });
  } catch (err) {
    console.error("Gemini proxy failure", err);
    return res.status(502).json({ error: "Upstream AI error" });
  }
}
