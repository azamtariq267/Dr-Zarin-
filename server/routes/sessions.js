import { Router } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { q, one, tx } from "../db.js";
import { requireAuth } from "../auth.js";
import { ApiError, ISO, clean, isoUtc, label24, notify, sqlTime12, todayPK, uid } from "../util.js";
import { cancelMeeting, ensureMeeting, meetingFor, meetingView, rescheduleMeeting, setMeetingStatus } from "../services/meetings.js";
import { createLiveKitToken, livekitConfigured } from "../services/livekit.js";
import { sessionAudience } from "../services/session-notifications.js";
import { getUser } from "../services/users.js";

// Education sessions: classes, conferences and public events with Zoom, LiveKit, or a pasted meeting link.
// Access is decided on the server for every request; hidden buttons are never the boundary.
const r = Router();
const doc = requireAuth("doctor"), trainee = requireAuth("trainee");
const livekitTokenLimit = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false, message: { message: "Too many session join requests. Please wait a minute." } });
const TYPES = ["conference", "lecture", "training", "awareness", "patient-education", "consultation", "other"];
const ACCESS = ["public", "trainees", "selected"];
const REC = ["public", "trainees", "selected", "none"];

const FIELDS = "s.*, u.name AS host_name";
const BASE = `SELECT ${FIELDS}, m.id AS m_id, m.provider AS m_provider, m.join_url AS m_join_url, m.start_url AS m_start_url, m.passcode AS m_passcode, m.status AS m_status, m.start_at AS m_start_at, m.duration_min AS m_duration, (SELECT COUNT(*) FROM session_participants sp WHERE sp.session_id = s.id) AS participant_count FROM sessions s JOIN users u ON u.id = s.host_id LEFT JOIN meetings m ON m.session_id = s.id`;

async function viewer(req) { // optional sign-in for public endpoints
  try { const p = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), process.env.JWT_SECRET || "dev-only-secret-change-me"); const u = await getUser(p.id); return u && (u.role === "doctor" || u.status === "approved") ? u : null; } catch { return null; }
}
const invitedTo = async (sid, uid_) => !!(uid_ && await one("SELECT 1 FROM session_participants WHERE session_id = ? AND user_id = ?", [sid, uid_]));
const isHost = (u, s) => u?.role === "doctor" && u.id === s.host_id;
const allowed = (rule, u, invited, host) => host || rule === "public" || (rule === "trainees" && u?.role === "trainee") || (rule === "selected" && invited);

async function mapSession(s, u, { host = false } = {}) {
  const invited = host ? false : await invitedTo(s.id, u?.id);
  const can = allowed(s.access, u, invited, host);
  const m = s.m_id ? { id: s.m_id, provider: s.m_provider, join_url: s.m_join_url, start_url: s.m_start_url, passcode: s.m_passcode, status: s.m_status, start_at: s.m_start_at, duration_min: s.m_duration } : null;
  const open = ["scheduled", "live"].includes(s.status);
  const recOk = !!s.recording_url && allowed(s.recording_access, u, invited, host);
  return {
    id: s.id, title: s.title, description: s.description || "", type: s.type, presenter: s.presenter || s.host_name, hostName: s.host_name,
    startAt: s.start_at, date: s.start_at.slice(0, 10), time: sqlTime12(s.start_at.slice(11)), durationMin: s.duration_min, timezone: s.timezone,
    access: s.access, status: s.status, chatEnabled: !!s.chat_enabled, summary: s.summary || "", invited,
    hasRecording: !!s.recording_url, recordingUrl: recOk ? s.recording_url : null, recordingAccess: host ? s.recording_access : undefined,
    joinUrl: can && open && m && m.status !== "cancelled" && (m.provider !== "livekit" || s.status === "live") ? m.join_url : null, passcode: can && open && m ? m.passcode : null,
    hasMeeting: !!m, meeting: host ? meetingView(m, { host: true }) : undefined, participantCount: host ? s.participant_count : undefined,
    createdAt: isoUtc(s.created_at),
  };
}
const startLocal = (b) => { if (b.startAt) return String(b.startAt).replace("T", " ").slice(0, 19).padEnd(19, ":00").slice(0, 19); const t = label24(b.time) || (/^\d{2}:\d{2}$/.test(b.time || "") ? `${b.time}:00` : null); return ISO.test(b.date || "") && t ? `${b.date} ${t}` : null; };

async function participantsOf(sid) { return q("SELECT u.id, u.name, u.email, t.institution FROM session_participants sp JOIN users u ON u.id = sp.user_id LEFT JOIN trainee_profiles t ON t.user_id = u.id WHERE sp.session_id = ? ORDER BY u.name", [sid]); }
const audience = (s) => sessionAudience(s);
const fmt = (s) => `${s.start_at.slice(0, 10)} at ${sqlTime12(s.start_at.slice(11))}`;
const mine = async (req) => { const s = await one(`${BASE} WHERE s.id = ? AND s.deleted_at IS NULL`, [req.params.id]); if (!s || s.host_id !== req.user.id) throw new ApiError(404, "Session not found."); return s; };

// ---------------- public ----------------
r.get("/sessions/public", async (req, res) => {
  const u = await viewer(req);
  const rows = await q(`${BASE} WHERE s.access = 'public' AND s.status IN ('scheduled','live','completed') AND s.deleted_at IS NULL ORDER BY s.start_at`);
  const list = await Promise.all(rows.map((s) => mapSession(s, u)));
  res.json({ live: list.filter((s) => s.status === "live"), upcoming: list.filter((s) => s.status === "scheduled"), past: list.filter((s) => s.status === "completed").reverse() });
});

r.post("/sessions/:id/livekit-token", livekitTokenLimit, async (req, res) => {
  const u = await viewer(req);
  const s = await one(`${BASE} WHERE s.id = ? AND s.deleted_at IS NULL`, [req.params.id]);
  if (!s) throw new ApiError(404, "Session not found.");
  if (s.status !== "live") throw new ApiError(409, "The host has not started this session yet.");
  if (s.m_provider !== "livekit" || !s.m_id || s.m_status === "cancelled") throw new ApiError(409, "This session is not using a LiveKit room.");
  if (!livekitConfigured()) throw new ApiError(503, "LiveKit is not configured on the server.");
  const host = isHost(u, s);
  const invited = host ? false : await invitedTo(s.id, u?.id);
  if (!allowed(s.access, u, invited, host)) throw new ApiError(403, "You are not allowed to join this session.");

  const identity = uid("lk_");
  const participantName = u?.name || "Guest";
  const { serverUrl, token } = await createLiveKitToken({
    roomName: s.m_provider_meeting_id || s.id,
    identity,
    name: participantName,
    ttlMinutes: Math.min(Number(s.m_duration || 60) + 30, 630),
    chatEnabled: !!s.chat_enabled,
  });
  res.json({ serverUrl, token, participantName, title: s.title, chatEnabled: !!s.chat_enabled });
});

// ---------------- trainee ----------------
const VISIBLE = `s.deleted_at IS NULL AND s.status IN ('scheduled','live','completed') AND (s.access IN ('public','trainees') OR (s.access = 'selected' AND EXISTS (SELECT 1 FROM session_participants sp WHERE sp.session_id = s.id AND sp.user_id = ?)))`;
r.get("/trainee/sessions", trainee, async (req, res) => {
  const list = await Promise.all((await q(`${BASE} WHERE ${VISIBLE} ORDER BY s.start_at`, [req.user.id])).map((s) => mapSession(s, req.user)));
  res.json({ live: list.filter((s) => s.status === "live"), upcoming: list.filter((s) => s.status === "scheduled"), past: list.filter((s) => s.status === "completed").reverse() });
});
r.get("/trainee/overview", trainee, async (req, res) => {
  const list = await Promise.all((await q(`${BASE} WHERE ${VISIBLE} ORDER BY s.start_at`, [req.user.id])).map((s) => mapSession(s, req.user)));
  const upcoming = list.filter((s) => s.status === "scheduled");
  const [{ appts }] = await q("SELECT COUNT(*) AS appts FROM appointments WHERE patient_id = ? AND status IN ('pending','confirmed') AND deleted_at IS NULL AND appt_date >= ?", [req.user.id, todayPK()]);
  res.json({ live: list.filter((s) => s.status === "live"), upcoming: upcoming.slice(0, 5), invitations: upcoming.filter((s) => s.invited), recordings: list.filter((s) => s.status === "completed" && s.recordingUrl).reverse().slice(0, 4), counts: { upcoming: upcoming.length, recordings: list.filter((s) => s.recordingUrl).length, appointments: appts } });
});

// ---------------- doctor / host ----------------
r.get("/doctor/sessions", doc, async (req, res) => res.json(await Promise.all((await q(`${BASE} WHERE s.host_id = ? AND s.deleted_at IS NULL ORDER BY s.start_at DESC`, [req.user.id])).map((s) => mapSession(s, req.user, { host: true })))));
r.get("/doctor/sessions/:id", doc, async (req, res) => { const s = await mine(req); res.json({ ...(await mapSession(s, req.user, { host: true })), participants: await participantsOf(s.id) }); });

function bodyFields(b, base = {}) {
  const f = { ...base };
  if ("title" in b) { f.title = clean(b.title, 190); if (f.title.length < 3) throw new ApiError(400, "Enter a session title."); }
  if ("description" in b) f.description = clean(b.description, 4000);
  if ("type" in b) { if (!TYPES.includes(b.type)) throw new ApiError(400, "Choose a session type."); f.type = b.type; }
  if ("presenter" in b) f.presenter = clean(b.presenter, 120);
  if ("access" in b) { if (!ACCESS.includes(b.access)) throw new ApiError(400, "Choose who can join."); f.access = b.access; }
  if ("durationMin" in b) { const d = Math.round(Number(b.durationMin)); if (!(d >= 5 && d <= 600)) throw new ApiError(400, "Duration must be between 5 and 600 minutes."); f.duration_min = d; }
  if ("chatEnabled" in b) f.chat_enabled = b.chatEnabled ? 1 : 0;
  if ("recordingAccess" in b) { if (!REC.includes(b.recordingAccess)) throw new ApiError(400, "Invalid recording access."); f.recording_access = b.recordingAccess; }
  if (b.startAt || b.date) { const st = startLocal(b); if (!st) throw new ApiError(400, "Choose a valid start date and time."); f.start_at = st; }
  return f;
}

r.post("/doctor/sessions", doc, async (req, res) => {
  const b = req.body || {};
  const f = bodyFields(b, { type: "lecture", access: "trainees", duration_min: 60, chat_enabled: 1, recording_access: "none", presenter: req.user.name, description: "" });
  if (!f.title || !f.start_at) throw new ApiError(400, "Title and start date/time are required.");
  const status = b.status === "scheduled" ? "scheduled" : "draft";
  if (status === "scheduled" && f.start_at.slice(0, 10) < todayPK()) throw new ApiError(400, "Pick a start date that is not in the past.");
  if (status === "scheduled" && !b.createMeeting && !b.meetingUrl) throw new ApiError(400, "Create a Zoom or LiveKit meeting, or provide an HTTPS meeting link before publishing.");
  const ids = Array.isArray(b.participantIds) ? [...new Set(b.participantIds.map(String))] : [];
  if (f.access === "selected" && status === "scheduled" && !ids.length) throw new ApiError(400, "Select at least one participant for a selected-participants session.");
  const id = uid("s_");
  await tx(async (c) => {
    await q("INSERT INTO sessions (id, title, description, type, host_id, presenter, start_at, duration_min, access, status, chat_enabled, recording_access) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [id, f.title, f.description, f.type, req.user.id, f.presenter, f.start_at, f.duration_min, f.access, "draft", f.chat_enabled, f.recording_access], c);
    for (const uidd of ids) await q("INSERT IGNORE INTO session_participants (session_id, user_id, invited_by) SELECT ?, id, ? FROM users WHERE id = ? AND role = 'trainee' AND status = 'approved' AND disabled_at IS NULL", [id, req.user.id, uidd], c);
  });
  let meetingError;
  if (b.createMeeting || b.meetingUrl) { try { await ensureMeeting({ kind: "session", entityId: id, topic: f.title, startAt: f.start_at, durationMin: f.duration_min, agenda: f.description, manualUrl: b.meetingUrl, provider: b.meetingProvider || "zoom", actorId: req.user.id }); } catch (e) { meetingError = e.message; } }
  if (status === "scheduled" && !meetingError) await q("UPDATE sessions SET status = 'scheduled' WHERE id = ?", [id]);
  const s = await one(`${BASE} WHERE s.id = ?`, [id]);
  if (s.status === "scheduled") for (const a of await audience(s)) await notify(a.id, `New session: ${s.title} on ${fmt(s)}.`, a.link);
  res.status(201).json({ ...(await mapSession(s, req.user, { host: true })), meetingError });
});

// Edit; changing the time postpones the session and updates the linked meeting where supported.
r.put("/doctor/sessions/:id", doc, async (req, res) => {
  const s = await mine(req);
  if (["completed", "cancelled"].includes(s.status)) throw new ApiError(409, `A ${s.status} session cannot be edited.`);
  const f = bodyFields(req.body || {});
  if (f.access === "selected" || (!f.access && s.access === "selected")) { /* participants managed separately */ }
  const changedStart = f.start_at && f.start_at !== s.start_at;
  const sets = Object.keys(f).map((k) => `${k} = ?`);
  if (changedStart) sets.push("reminder_sent_at = NULL", "start_notified_at = NULL");
  if (!sets.length) return res.json(await mapSession(s, req.user, { host: true }));
  await q(`UPDATE sessions SET ${sets.join(", ")} WHERE id = ?`, [...Object.values(f), s.id]);
  const n = await one(`${BASE} WHERE s.id = ?`, [s.id]);
  let warning;
  if ((f.start_at && f.start_at !== s.start_at) || (f.duration_min && f.duration_min !== s.duration_min) || (f.title && f.title !== s.title)) {
    warning = (await rescheduleMeeting("session", s.id, { topic: n.title, startAt: n.start_at, durationMin: n.duration_min })).warning;
    if (f.start_at && f.start_at !== s.start_at && n.status === "scheduled") for (const a of await audience(n)) await notify(a.id, `Session rescheduled: ${n.title} is now on ${fmt(n)}.`, a.link);
  }
  res.json({ ...(await mapSession(await one(`${BASE} WHERE s.id = ?`, [s.id]), req.user, { host: true })), warning });
});

r.post("/doctor/sessions/:id/publish", doc, async (req, res) => {
  const s = await mine(req); if (s.status !== "draft") throw new ApiError(409, "Only a draft can be published.");
  if (s.start_at.slice(0, 10) < todayPK()) throw new ApiError(400, "The start date is in the past. Edit the session first.");
  if (s.access === "selected" && !s.participant_count) throw new ApiError(400, "Select at least one participant first.");
  if (!s.m_id) throw new ApiError(409, "Create a Zoom or LiveKit meeting, or add an HTTPS meeting link before publishing.");
  await q("UPDATE sessions SET status = 'scheduled' WHERE id = ?", [s.id]);
  for (const a of await audience({ ...s, status: "scheduled" })) await notify(a.id, `New session: ${s.title} on ${fmt(s)}.`, a.link);
  res.json(await mapSession(await one(`${BASE} WHERE s.id = ?`, [s.id]), req.user, { host: true }));
});
r.post("/doctor/sessions/:id/meeting", doc, async (req, res) => {
  const s = await mine(req); if (["completed", "cancelled"].includes(s.status)) throw new ApiError(409, "This session is closed.");
  try { await ensureMeeting({ kind: "session", entityId: s.id, topic: s.title, startAt: s.start_at, durationMin: s.duration_min, agenda: s.description, manualUrl: req.body?.joinUrl, provider: req.body?.provider || "zoom", actorId: req.user.id }); }
  catch (e) { throw new ApiError(e.status || 502, e.message, e.extra); }
  res.json(await mapSession(await one(`${BASE} WHERE s.id = ?`, [s.id]), req.user, { host: true }));
});
r.post("/doctor/sessions/:id/start", doc, async (req, res) => {
  const s = await mine(req); if (s.status !== "scheduled") throw new ApiError(409, "Only a scheduled session can be started.");
  if (!s.m_id) throw new ApiError(409, "Add a Zoom or LiveKit meeting (or a meeting link) before starting.");
  await q("UPDATE sessions SET status = 'live' WHERE id = ?", [s.id]); await setMeetingStatus("session", s.id, "live");
  for (const a of await audience(s)) await notify(a.id, `${s.title} is live now. Join from your sessions page.`, a.link);
  res.json(await mapSession(await one(`${BASE} WHERE s.id = ?`, [s.id]), req.user, { host: true }));
});
r.post("/doctor/sessions/:id/end", doc, async (req, res) => {
  const s = await mine(req); if (s.status !== "live") throw new ApiError(409, "Only a live session can be ended.");
  await q("UPDATE sessions SET status = 'completed' WHERE id = ?", [s.id]); await setMeetingStatus("session", s.id, "ended");
  res.json(await mapSession(await one(`${BASE} WHERE s.id = ?`, [s.id]), req.user, { host: true }));
});
r.post("/doctor/sessions/:id/cancel", doc, async (req, res) => {
  const s = await mine(req); if (!["draft", "scheduled"].includes(s.status)) throw new ApiError(409, "Only a draft or scheduled session can be cancelled.");
  const w = await cancelMeeting("session", s.id);
  await q("UPDATE sessions SET status = 'cancelled' WHERE id = ?", [s.id]);
  if (s.status === "scheduled") for (const a of await audience(s)) await notify(a.id, `Session cancelled: ${s.title} (${fmt(s)}).`, a.link);
  res.json({ ...(await mapSession(await one(`${BASE} WHERE s.id = ?`, [s.id]), req.user, { host: true })), warning: w.warning });
});
r.delete("/doctor/sessions/:id", doc, async (req, res) => {
  const s = await mine(req); if (s.status === "live") throw new ApiError(409, "End the live session first.");
  const w = await cancelMeeting("session", s.id, { remove: true });
  await q("UPDATE sessions SET deleted_at = UTC_TIMESTAMP() WHERE id = ?", [s.id]);
  res.json({ ok: true, warning: w.warning });
});
r.put("/doctor/sessions/:id/recording", doc, async (req, res) => {
  const s = await mine(req); const { recordingUrl = "", recordingAccess, summary } = req.body || {};
  if (recordingUrl && !/^https:\/\/\S+$/i.test(recordingUrl.trim())) throw new ApiError(400, "Enter a valid https link to the recording.");
  const acc = REC.includes(recordingAccess) ? recordingAccess : s.recording_access;
  await q("UPDATE sessions SET recording_url = ?, recording_access = ?, summary = COALESCE(?, summary) WHERE id = ?", [recordingUrl.trim() || null, recordingUrl.trim() && acc === "none" ? s.access : acc, summary == null ? null : clean(summary, 4000), s.id]);
  res.json(await mapSession(await one(`${BASE} WHERE s.id = ?`, [s.id]), req.user, { host: true }));
});
r.get("/doctor/sessions/:id/participants", doc, async (req, res) => { const s = await mine(req); res.json(await participantsOf(s.id)); });
r.put("/doctor/sessions/:id/participants", doc, async (req, res) => {
  const s = await mine(req); const ids = [...new Set((req.body?.userIds || []).map(String))];
  const before = new Set((await participantsOf(s.id)).map((p) => p.id));
  await tx(async (c) => {
    await q("DELETE FROM session_participants WHERE session_id = ?", [s.id], c);
    for (const id of ids) await q("INSERT IGNORE INTO session_participants (session_id, user_id, invited_by) SELECT ?, id, ? FROM users WHERE id = ? AND role = 'trainee' AND status = 'approved' AND disabled_at IS NULL", [s.id, req.user.id, id], c);
  });
  const after = await participantsOf(s.id);
  if (s.status === "scheduled" || s.status === "live") for (const p of after) if (!before.has(p.id)) await notify(p.id, `You were invited to: ${s.title} on ${fmt(s)}.`, "/trainee/sessions");
  res.json(after);
});

export default r;
