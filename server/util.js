import crypto from "node:crypto";
import { q } from "./db.js";

export const SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";
export const uid = (p = "") => p + crypto.randomBytes(6).toString("hex");
export const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
export class ApiError extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; } }
export const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const TZ = "Asia/Karachi";
export const todayPK = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const pad = (n) => String(n).padStart(2, "0");
export const addDaysISO = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// "09:00:00" -> "09:00 AM"
export const sqlTime12 = (t) => { const [h, m] = String(t).split(":").map(Number); return `${pad(h % 12 || 12)}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`; };
// "09:00 AM" -> "09:00:00" (null if malformed)
export const label24 = (s) => { const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(s || "").trim()); if (!m) return null; return `${pad((+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0))}:${m[2]}:00`; };
export const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
export const to12 = (m) => { const h = Math.floor(m / 60); return `${pad(h % 12 || 12)}:${pad(m % 60)} ${h >= 12 ? "PM" : "AM"}`; };
export const isoUtc = (s) => (s ? `${String(s).replace(" ", "T")}Z` : null);
export const j = (v, fallback) => { if (v == null) return fallback; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return fallback; } };

// Sequential, year-based codes (APT-2026-001) that stay unique under concurrency; call inside a transaction.
export async function nextCode(conn, name) {
  const yr = Number(todayPK().slice(0, 4));
  await q("INSERT INTO counters (name, yr, value) VALUES (?, ?, LAST_INSERT_ID(1)) ON DUPLICATE KEY UPDATE value = LAST_INSERT_ID(value + 1)", [name, yr], conn);
  const [{ n }] = await q("SELECT LAST_INSERT_ID() AS n", [], conn);
  return `${name}-${yr}-${String(n).padStart(3, "0")}`;
}

export async function notify(userId, text, link = "", conn) {
  await q("INSERT INTO notifications (id, user_id, text, link) VALUES (?, ?, ?, ?)", [uid("n_"), userId, String(text).slice(0, 500), link], conn);
}
export const clean = (s, n) => String(s ?? "").trim().slice(0, n);

// Audit trail for clinically or administratively significant actions.
export const audit = (actorId, action, entity, entityId, details = {}, conn) => q("INSERT INTO audit_log (actor_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)", [actorId || null, action, entity, entityId || null, JSON.stringify(details)], conn);
// <input type="datetime-local"> values are Pakistan time (UTC+5, no DST); the database keeps UTC.
export const pktToUtc = (s) => { if (!s) return null; const d = new Date(`${String(s).slice(0, 16)}:00+05:00`); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 19).replace("T", " "); };
export const utcToPkt = (s) => { if (!s) return ""; const d = new Date(`${String(s).replace(" ", "T")}Z`); return new Date(d.getTime() + 5 * 3600e3).toISOString().slice(0, 16); };
