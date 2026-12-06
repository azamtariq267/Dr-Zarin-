import { q, one } from "../db.js";
import { ApiError, TZ, uid } from "../util.js";
import { createLiveKitMeeting, livekitConfigured } from "./livekit.js";

// MeetingProvider abstraction: Zoom meetings are created through server-to-server OAuth;
// LiveKit uses a server-generated WebRTC room token; 'manual' stores a pasted meeting link.
const env = () => ({
  accountId: process.env.ZOOM_ACCOUNT_ID, clientId: process.env.ZOOM_CLIENT_ID, clientSecret: process.env.ZOOM_CLIENT_SECRET,
  oauth: (process.env.ZOOM_OAUTH_BASE || "https://zoom.us").replace(/\/$/, ""), api: (process.env.ZOOM_API_BASE || "https://api.zoom.us/v2").replace(/\/$/, ""), host: process.env.ZOOM_HOST_USER || "me",
});
export const zoomConfigured = () => { const e = env(); return !!(e.accountId && e.clientId && e.clientSecret); };
const ZOOM_TIMEOUT_MS = Math.max(1000, Number(process.env.ZOOM_TIMEOUT_MS) || 10000);
async function fetch(input, init = {}) {
  try {
    return await globalThis.fetch(input, { ...init, signal: AbortSignal.timeout(ZOOM_TIMEOUT_MS) });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new ApiError(504, "Zoom did not respond in time. Please try again.");
    }
    console.error("Zoom connection failed:", error?.cause?.code || error?.name || "unknown error");
    throw new ApiError(503, "Zoom could not be reached. Check the server connection and try again.");
  }
}

let cached = { token: "", exp: 0 };
async function token(force = false) {
  if (!force && cached.token && cached.exp > Date.now() + 30000) return cached.token;
  const e = env();
  const r = await fetch(`${e.oauth}/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(e.accountId)}`, { method: "POST", headers: { Authorization: "Basic " + Buffer.from(`${e.clientId}:${e.clientSecret}`).toString("base64") } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.access_token) throw new ApiError(502, `Zoom sign-in failed: ${body.reason || body.error || r.status}. Check the Zoom credentials.`);
  cached = { token: body.access_token, exp: Date.now() + (body.expires_in || 3600) * 1000 };
  return cached.token;
}
async function zoom(path, { method = "GET", body } = {}, retry = true) {
  const e = env();
  const r = await fetch(`${e.api}${path}`, { method, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && retry) { await token(true); return zoom(path, { method, body }, false); }
  if (r.status === 204) return {};
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(502, `Zoom: ${data.message || r.status}`);
  return data;
}
const zoomStart = (s) => String(s).slice(0, 19).replace(" ", "T"); // local Asia/Karachi wall-clock time
const settings = { host_video: true, participant_video: true, join_before_host: false, waiting_room: true, mute_upon_entry: true, approval_type: 2, auto_recording: "none" };

export async function createZoom({ topic, startAt, durationMin, agenda = "" }) {
  const d = await zoom(`/users/${encodeURIComponent(env().host)}/meetings`, { method: "POST", body: { topic, type: 2, start_time: zoomStart(startAt), duration: durationMin, timezone: TZ, agenda, settings } });
  if (!d.id || !d.join_url || !d.start_url) throw new ApiError(502, "Zoom returned incomplete meeting details. Check the Zoom host and meeting permissions.");
  return { provider: "zoom", providerMeetingId: String(d.id), joinUrl: d.join_url, startUrl: d.start_url, passcode: d.password || null };
}

const cols = "id, provider, provider_meeting_id, join_url, start_url, passcode, topic, start_at, duration_min, timezone, status, appointment_id, session_id";
export const meetingFor = (kind, id, conn) => one(`SELECT ${cols} FROM meetings WHERE ${kind === "session" ? "session_id" : "appointment_id"} = ?`, [id], conn);

const URL_RE = /^https:\/\/[^\s]+$/i;
// Creates (or replaces) the meeting for an appointment/session. Zoom is the default provider.
export async function ensureMeeting({ kind, entityId, topic, startAt, durationMin, agenda, manualUrl, provider = "zoom", actorId }) {
  const existing = await meetingFor(kind, entityId);
  if (manualUrl) {
    if (!URL_RE.test(manualUrl.trim())) throw new ApiError(400, "Enter a valid https meeting link.");
    if (existing?.provider === "zoom") await removeProviderMeeting(existing);
    const m = { provider: "manual", providerMeetingId: null, joinUrl: manualUrl.trim().slice(0, 600), startUrl: null, passcode: null };
    return save(existing, m, { kind, entityId, topic, startAt, durationMin, actorId });
  }
  if (provider === "livekit") {
    if (!livekitConfigured()) throw new ApiError(409, "LiveKit is not connected on the server. Add LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.");
    if (existing?.provider === "livekit" && existing.status !== "cancelled") return existing;
    if (existing?.provider === "zoom") await removeProviderMeeting(existing);
    return save(existing, createLiveKitMeeting({ sessionId: entityId }), { kind, entityId, topic, startAt, durationMin, actorId });
  }
  if (provider !== "zoom") throw new ApiError(400, "Choose Zoom, LiveKit, or provide a meeting link.");
  if (!zoomConfigured()) throw new ApiError(409, "Zoom is not connected on the server. Paste a meeting link instead, or add the ZOOM_* settings.", { code: "ZOOM_NOT_CONFIGURED" });
  if (existing?.provider === "zoom" && existing.status !== "cancelled") return existing;
  return save(existing, await createZoom({ topic, startAt, durationMin, agenda }), { kind, entityId, topic, startAt, durationMin, actorId });
}
async function save(existing, m, { kind, entityId, topic, startAt, durationMin, actorId }) {
  if (existing) {
    await q("UPDATE meetings SET provider=?, provider_meeting_id=?, join_url=?, start_url=?, passcode=?, topic=?, start_at=?, duration_min=?, status='scheduled' WHERE id=?", [m.provider, m.providerMeetingId, m.joinUrl, m.startUrl, m.passcode, topic, startAt, durationMin, existing.id]);
    return one(`SELECT ${cols} FROM meetings WHERE id = ?`, [existing.id]);
  }
  const id = uid("mt_");
  await q(`INSERT INTO meetings (id, provider, provider_meeting_id, join_url, start_url, passcode, topic, start_at, duration_min, status, ${kind === "session" ? "session_id" : "appointment_id"}, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)`, [id, m.provider, m.providerMeetingId, m.joinUrl, m.startUrl, m.passcode, topic, startAt, durationMin, entityId, actorId || null]);
  return one(`SELECT ${cols} FROM meetings WHERE id = ?`, [id]);
}
async function removeProviderMeeting(m) { if (m.provider === "zoom" && m.provider_meeting_id && zoomConfigured()) await zoom(`/meetings/${m.provider_meeting_id}`, { method: "DELETE" }); }

// Move a meeting to a new time (postpone). Returns { warning } instead of throwing if Zoom is unreachable, so the booking change is never lost.
export async function rescheduleMeeting(kind, entityId, { topic, startAt, durationMin }) {
  const m = await meetingFor(kind, entityId); if (!m) return {};
  await q("UPDATE meetings SET start_at = ?, duration_min = ?, topic = ? WHERE id = ?", [startAt, durationMin, topic, m.id]);
  if (m.provider === "zoom" && zoomConfigured()) {
    try { await zoom(`/meetings/${m.provider_meeting_id}`, { method: "PATCH", body: { topic, start_time: zoomStart(startAt), duration: durationMin, timezone: TZ } }); }
    catch (e) { return { warning: `Time saved, but Zoom could not be updated (${e.message}). Update the meeting time in Zoom.` }; }
  }
  return {};
}
export async function cancelMeeting(kind, entityId, { remove = false } = {}) {
  const m = await meetingFor(kind, entityId); if (!m) return {};
  let warning;
  try { await removeProviderMeeting(m); } catch (e) { warning = `The booking was cancelled, but the Zoom meeting could not be deleted (${e.message}). Delete it in Zoom.`; }
  if (remove) await q("DELETE FROM meetings WHERE id = ?", [m.id]); else await q("UPDATE meetings SET status = 'cancelled' WHERE id = ?", [m.id]);
  return { warning };
}
export const setMeetingStatus = (kind, entityId, status) => q(`UPDATE meetings SET status = ? WHERE ${kind === "session" ? "session_id" : "appointment_id"} = ? AND status <> 'cancelled'`, [status, entityId]);

// What each audience may see. start_url (the host link) is only ever returned to the host.
export function meetingView(m, { host = false, joinable = true } = {}) {
  if (!m) return null;
  return { id: m.id, provider: m.provider, status: m.status, startAt: m.start_at, durationMin: m.duration_min, ...(joinable && m.status !== "cancelled" ? { joinUrl: m.join_url, passcode: m.passcode } : {}), ...(host ? { hostUrl: m.start_url || m.join_url, joinUrl: m.join_url, passcode: m.passcode } : {}) };
}
