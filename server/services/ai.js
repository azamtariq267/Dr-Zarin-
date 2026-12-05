import { GoogleGenAI } from "@google/genai";
import { ApiError } from "../util.js";

// Google Gemini service for controlled writing assistance and the website-navigation chat.
// - The API key and model come from server/.env (GEMINI_API_KEY, GEMINI_MODEL); the browser never sees them.
// - Transient failures (HTTP 500/502/503/504, timeouts, dropped connections) are retried a few times with
//   exponential backoff and jitter. Bad keys, unknown models, bad requests and quota errors are NOT retried.
// - Every failure is turned into a short, safe ApiError so users can keep editing the text manually.

const DEFAULT_MODEL = "gemini-flash-latest"; // alias for the newest stable Flash model; pin an exact name in .env if you prefer
const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 15000);
const MAX_RETRIES = 2; // so at most 3 attempts in total
const MAX_OUTPUT_TOKENS = 2048; // input is limited to 2000 characters; the headroom also covers any internal "thinking" tokens

export const aiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

let cached = { key: null, base: null, client: null };
function getClient() {
  const key = process.env.GEMINI_API_KEY;
  const base = process.env.GEMINI_API_BASE || ""; // only used by tests, to point at a local stand-in
  if (!cached.client || cached.key !== key || cached.base !== base) {
    const httpOptions = { timeout: TIMEOUT_MS, retryOptions: { attempts: 1 } }; // we do our own bounded retries
    if (base) httpOptions.baseUrl = base;
    cached = { key, base, client: new GoogleGenAI({ apiKey: key, httpOptions }) };
  }
  return cached.client;
}

const NETWORK_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN", "EPIPE", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT"]);

// Decide what kind of failure this was. Returns { kind, status }.
export function classify(err) {
  const status = Number(err?.status) || 0;
  const text = String(err?.message || "");
  const causeCode = err?.cause?.code || err?.code;
  if (err?.name === "AbortError" || err?.name === "TimeoutError" || /timed? ?out|ETIMEDOUT|aborted/i.test(text) || causeCode === "ETIMEDOUT") return { kind: "timeout", status };
  if (!status && (NETWORK_CODES.has(causeCode) || /fetch failed|network|socket/i.test(text))) return { kind: "network", status };
  if (status === 401 || status === 403 || /API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(text)) return { kind: "key", status };
  if (status === 404 || /models?\/.*(not found|is not supported)|not found for API version/i.test(text)) return { kind: "model", status };
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(text)) return { kind: "quota", status };
  if ([500, 502, 503, 504].includes(status) || /UNAVAILABLE|overloaded/i.test(text)) return { kind: "transient", status };
  if (status >= 400 && status < 500) return { kind: "bad_request", status };
  return { kind: "unknown", status };
}

const RETRYABLE = new Set(["transient", "timeout", "network"]);

// What the user sees. Details (status, kind) go to the server log only; the key and the text are never logged.
const FAILURES = {
  key: [502, "AI_KEY_REJECTED", "Gemini is not set up correctly on this server. Please contact the site administrator."],
  model: [502, "AI_MODEL_UNAVAILABLE", "The configured Gemini model is unavailable. Please contact the site administrator."],
  quota: [429, "AI_QUOTA_REACHED", "Gemini has reached its usage limit. Please try again later."],
  bad_request: [502, "AI_REQUEST_REJECTED", "Gemini could not process this request. Please try shorter text or rephrase your question."],
  timeout: [504, "AI_TIMEOUT", "Gemini took too long to respond. Please try again."],
  network: [503, "AI_TEMPORARILY_UNAVAILABLE", "Gemini could not be reached. Please try again later."],
  transient: [503, "AI_TEMPORARILY_UNAVAILABLE", "Gemini is busy right now. Please try again in a moment."],
  unknown: [502, "AI_ERROR", "Gemini returned an error. Please try again."],
};
const failure = (kind) => { const [status, code, message] = FAILURES[kind] || FAILURES.unknown; return new ApiError(status, message, { code }); };

// Exponential backoff with jitter: wait a random time between 0 and base * 2^attempt (capped at 4 s).
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const backoffMs = (attempt) => Math.random() * Math.min(4000, Number(process.env.AI_RETRY_BASE_MS || 500) * 2 ** attempt);

function readText(response) {
  const reason = response?.promptFeedback?.blockReason || response?.candidates?.[0]?.finishReason;
  if (response?.promptFeedback?.blockReason || ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"].includes(reason)) {
    throw new ApiError(422, "Gemini declined this request. Please rephrase your text or question.", { code: "AI_BLOCKED" });
  }
  const parts = response?.candidates?.[0]?.content?.parts || [];
  const out = parts.map((p) => (typeof p.text === "string" && !p.thought ? p.text : "")).join(" ").trim();
  if (!out) throw new ApiError(502, "Gemini returned no response. Please try again.", { code: "AI_EMPTY_RESPONSE" });
  return out;
}

async function generate({ contents, system, maxOutputTokens }) {
  if (!aiConfigured()) throw new ApiError(503, "Gemini is not configured on this server. You can continue without AI.", { code: "AI_NOT_CONFIGURED" });
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await getClient().models.generateContent({
        model,
        contents,
        config: { systemInstruction: system, maxOutputTokens, temperature: 0.3 },
      });
      return readText(response);
    } catch (err) {
      if (err instanceof ApiError) throw err; // our own empty/blocked errors: do not retry
      const { kind, status } = classify(err);
      if (RETRYABLE.has(kind) && attempt < MAX_RETRIES) { await sleep(backoffMs(attempt)); continue; }
      console.error(`AI request failed (${kind}${status ? `, HTTP ${status}` : ""}, attempt ${attempt + 1}).`);
      throw failure(kind);
    }
  }
}

// Rewrites `text` following the `system` instructions. Returns the suggestion; never saves anything.
export async function enhanceText({ text, system }) {
  return generate({ contents: text, system, maxOutputTokens: MAX_OUTPUT_TOKENS });
}

const CHAT_SYSTEM = [
  "You are the ZarinCare website assistant. Help users navigate this website and explain registration, appointment booking, and public educational pages.",
  "You cannot access user accounts, appointments, medical records, schedules, or live website data. Never claim that you have checked or changed anything.",
  "Do not diagnose, assess symptoms, interpret test results, recommend treatment, or prescribe medicine. Do not ask for health or identifying details.",
  "For personal clinical questions, direct the user to their doctor. For an emergency, tell them to contact local emergency services immediately.",
  "Be concise, kind, and clear. If you do not know a website detail, say so and direct the user to the Contact page.",
].join(" ");

export async function chatWithGemini(messages) {
  const contents = messages.map(({ role, content }) => ({
    role: role === "assistant" ? "model" : "user",
    parts: [{ text: content }],
  }));
  return generate({ contents, system: CHAT_SYSTEM, maxOutputTokens: 1024 });
}
