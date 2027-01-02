import OpenAI from "openai";

const DEFAULT_MODEL = (typeof process !== "undefined" && process.env?.SSFT_AGENT_MODEL) || "gpt-4.1-mini";

function envGet(name) {
  if (typeof process !== "undefined" && process.env?.[name]) return process.env[name];
  try {
    return globalThis.Netlify?.env?.get?.(name) || undefined;
  } catch {
    return undefined;
  }
}

function createOpenAIClient() {
  if (typeof process === "undefined") return null;
  if (process.env?.OPENAI_API_KEY || process.env?.OPENAI_BASE_URL) return new OpenAI();
  const pairs = [
    ["OPENAI_API_KEY", "OPENAI_BASE_URL"],
    ["NETLIFY_AI_GATEWAY_KEY", "NETLIFY_AI_GATEWAY_URL"],
  ];
  for (const [keyName, urlName] of pairs) {
    const apiKey = envGet(keyName);
    const baseURL = envGet(urlName);
    if (apiKey && baseURL) return new OpenAI({ apiKey, baseURL });
  }
  return null;
}

async function completeJson({ system, user, clientOverride = null }) {
  const client = clientOverride ?? createOpenAIClient();
  if (!client) return null;
  const completion = await Promise.race([
    client.chat.completions.create({
    model: DEFAULT_MODEL,
    temperature: 0,
    max_tokens: 900,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  }),
    new Promise((_, reject) => setTimeout(() => reject(new Error("Field extraction timed out")), 9000)),
  ]);
  const text = completion.choices?.[0]?.message?.content || "";
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function visionTimeoutMs() {
  const configured = Number(process.env?.SSFT_VISION_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : 12000;
}

async function completeVisionText({ prompt, imageBase64, mime = "image/png", clientOverride = null }) {
  const client = clientOverride ?? createOpenAIClient();
  if (!client || !imageBase64) return null;
  const completion = await Promise.race([
    client.chat.completions.create({
      model: DEFAULT_MODEL,
      temperature: 0,
      max_tokens: 1800,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: "data:" + mime + ";base64," + imageBase64 } },
          ],
        },
      ],
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error("Vision OCR timed out")), visionTimeoutMs())),
  ]);
  return completion.choices?.[0]?.message?.content || "";
}

export { DEFAULT_MODEL, completeJson, completeVisionText, createOpenAIClient };
