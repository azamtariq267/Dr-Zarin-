import { Router } from "express";
import { q, one } from "../db.js";
import { requireAuth } from "../auth.js";
import { ApiError, ISO, clean, isoUtc, notify, todayPK } from "../util.js";
import { addTimeOff, availabilityFor, removeTimeOff, saveWeekly } from "../services/availability.js";
import { createAppointment, getRow, listFor, mapAppt, postpone, removeAppointment, setStatus, setupMeeting } from "../services/appointments.js";
import { cancelMeeting, zoomConfigured } from "../services/meetings.js";
import { livekitConfigured } from "../services/livekit.js";
import { imagekitConfigured } from "../services/imagekit.js";
import { getUser, publicUser, settingsOf } from "../services/users.js";
import { j } from "../util.js";

const r = Router();
const doc = requireAuth("doctor");
const staff = requireAuth(["doctor", "admin"]);

r.get("/doctor/dashboard", doc, async (req, res) => {
  const id = req.user.id, today = todayPK();
  const mine = await listFor("doctor", id);
  const [{ revenue }] = await q("SELECT COALESCE(SUM(amount),0) AS revenue FROM payments WHERE doctor_id = ? AND status = 'paid'", [id]);
  res.json({
    stats: { patients: new Set(mine.map((a) => a.patientId)).size, today: mine.filter((a) => a.date === today && !["cancelled", "no-show"].includes(a.status)).length, pending: mine.filter((a) => a.status === "pending").length, revenue: Number(revenue) },
    pending: mine.filter((a) => a.status === "pending").slice(0, 5),
    upcoming: mine.filter((a) => ["confirmed", "checked-in"].includes(a.status) && a.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5),
  });
});

r.get("/doctor/patients", doc, async (req, res) => {
  const mine = await listFor("doctor", req.user.id), today = todayPK();
  const ids = [...new Set(mine.map((a) => a.patientId))];
  res.json(ids.map((pid, i) => {
    const ap = mine.filter((a) => a.patientId === pid), first = ap[0];
    const next = ap.filter((a) => ["pending", "confirmed"].includes(a.status) && a.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    const last = ap.filter((a) => a.status === "completed").sort((a, b) => b.date.localeCompare(a.date))[0];
    return { id: pid, code: `PT-${String(i + 1).padStart(3, "0")}`, name: first.patientName, phone: first.patientPhone, gender: "", lastVisit: last?.date || null, nextAppointment: next?.date || null, status: next || last ? "Active" : "Inactive" };
  }));
});
// Search registered patients/trainees to schedule an appointment for them (name or phone, at least 2 characters).
r.get("/doctor/people", doc, async (req, res) => {
  const s = String(req.query.q || "").trim(); if (s.length < 2) return res.json([]);
  const like = `%${s.replace(/[%_]/g, "")}%`;
  res.json(await q("SELECT id, name, phone, role FROM users WHERE role IN ('patient','trainee') AND status = 'approved' AND verified = 1 AND disabled_at IS NULL AND (name LIKE ? OR phone LIKE ? OR email LIKE ?) ORDER BY name LIMIT 15", [like, like, like]));
});

// ---- appointment management: accept, postpone, cancel, delete, schedule, Zoom ----
r.get("/doctor/appointments", doc, async (req, res) => res.json(await listFor("doctor", req.user.id)));
r.post("/doctor/appointments", doc, async (req, res) => {
  const b = req.body || {};
  const out = await createAppointment({ actor: req.user, doctorId: req.user.id, patientId: b.patientId, mode: b.mode, centerRef: b.centerId, date: b.date, time: b.time, type: b.type, notes: b.notes, override: !!b.override, confirm: b.confirm !== false });
  res.status(201).json({ ...out.appointment, meetingError: out.meetingError, followUp: out.followUp });
});
r.patch("/doctor/appointments/:id", doc, async (req, res) => {
  const out = await setStatus(req.params.id, req.body?.status, req.user);
  res.json({ ...out.appointment, warning: out.warning, meetingError: out.meetingError });
});
r.post("/doctor/appointments/:id/postpone", doc, async (req, res) => { const out = await postpone(req.params.id, req.user, req.body || {}); res.json({ ...out.appointment, warning: out.warning }); });
r.delete("/doctor/appointments/:id", doc, async (req, res) => res.json(await removeAppointment(req.params.id, req.user)));
r.post("/doctor/appointments/:id/meeting", doc, async (req, res) => res.json(await setupMeeting(req.params.id, req.user.id, req.body?.joinUrl)));
r.delete("/doctor/appointments/:id/meeting", doc, async (req, res) => {
  const a = await getRow(req.params.id); if (!a || a.doctor_id !== req.user.id) throw new ApiError(404, "Appointment not found.");
  const w = await cancelMeeting("appointment", a.id, { remove: true });
  res.json({ ...mapAppt(await getRow(a.id), "doctor"), warning: w.warning });
});
r.get("/doctor/integrations", doc, (_, res) => res.json({ zoom: zoomConfigured(), livekit: livekitConfigured(), imagekit: imagekitConfigured() }));
r.get("/doctor/appointments/:id/history", doc, async (req, res) => {
  const a = await getRow(req.params.id); if (!a || a.doctor_id !== req.user.id) throw new ApiError(404, "Appointment not found.");
  res.json((await q("SELECT e.action, e.details, e.created_at, u.name AS actor FROM appointment_events e LEFT JOIN users u ON u.id = e.actor_id WHERE e.appointment_id = ? ORDER BY e.id", [a.id])).map((e) => ({ action: e.action, details: j(e.details, {}), actor: e.actor, at: isoUtc(e.created_at) })));
});

// ---- availability ----
r.get("/doctor/availability", doc, async (req, res) => res.json(await availabilityFor(req.user.id)));
r.put("/doctor/availability/weekly/:centerId", doc, async (req, res) => res.json(await saveWeekly(req.user.id, req.params.centerId, req.body || {})));
r.post("/doctor/availability/exceptions", doc, async (req, res) => res.status(201).json(await addTimeOff(req.user.id, req.body || {})));
r.delete("/doctor/availability/exceptions/:id", doc, async (req, res) => { await removeTimeOff(req.user.id, req.params.id); res.json({ ok: true }); });

// ---- payments ----
r.get("/doctor/payments", doc, async (req, res) => res.json((await q("SELECT p.*, u.name AS patient_name FROM payments p JOIN users u ON u.id = p.patient_id WHERE p.doctor_id = ? ORDER BY p.created_at DESC, p.id DESC", [req.user.id])).map((p) => ({ id: p.id, appointmentId: p.appointment_id, patientId: p.patient_id, patientName: p.patient_name, doctorId: p.doctor_id, service: p.service, date: p.pay_date, amount: p.amount, status: p.status, method: p.method, txnId: p.txn_id, paidAt: isoUtc(p.paid_at) }))));
r.patch("/doctor/payments/:id", doc, async (req, res) => {
  const p = await one("SELECT * FROM payments WHERE id = ? AND doctor_id = ?", [req.params.id, req.user.id]); const st = req.body?.status;
  if (!p || !["paid", "failed", "refunded", "unpaid"].includes(st)) throw new ApiError(400, "Invalid request.");
  await q("UPDATE payments SET status = ? WHERE id = ?", [st, p.id]);
  const owner = await getUser(p.patient_id);
  await notify(p.patient_id, `Payment ${p.id} marked ${st}.`, (owner?.role === "trainee" ? "/trainee" : "/patient") + "/payments");
  res.json({ id: p.id, status: st });
});

// ---- profile ----
r.get("/doctor/profile", doc, (req, res) => res.json(publicUser(req.user)));
r.put("/doctor/profile", doc, async (req, res) => {
  const { name, profile = {} } = req.body || {};
  const id = req.user.id, cur = req.user.profile;
  if (String(name || "").trim().length >= 3) await q("UPDATE users SET name = ? WHERE id = ?", [name.trim().slice(0, 120), id]);
  const sets = [], vals = [];
  const text = { education: 255, experience: 80, workplace: 190, location: 190, bio: 4000 };
  for (const [k, n] of Object.entries(text)) if (k in profile) { sets.push(`${k} = ?`); vals.push(clean(profile[k], n)); }
  if ("fee" in profile) { sets.push("fee = ?"); vals.push(Math.max(0, Math.round(Number(profile.fee)) || 3000)); }
  if ("certificates" in profile) { sets.push("certificates = ?"); vals.push(JSON.stringify(profile.certificates || [])); }
  if ("gallery" in profile) { sets.push("gallery = ?"); vals.push(JSON.stringify(profile.gallery || [])); }
  if ("settings" in profile) {
    const inc = profile.settings || {}, old = settingsOf(cur);
    const fu = { ...old.followUp, ...(inc.followUp || {}) };
    const next = { ...old, ...inc, followUp: { enabled: !!fu.enabled, days: Math.min(365, Math.max(1, Math.round(Number(fu.days)) || 30)), max: Math.min(10, Math.max(1, Math.round(Number(fu.max)) || 1)) } };
    sets.push("settings = ?"); vals.push(JSON.stringify(next));
  }
  if (sets.length) await q(`UPDATE doctor_profiles SET ${sets.join(", ")} WHERE user_id = ?`, [...vals, id]);
  res.json(publicUser(await getUser(id)));
});

// ---- trainee approvals ----
r.get("/doctor/trainees", staff, async (req, res) => res.json((await q("SELECT u.id, u.name, u.email, u.phone, u.status, u.verified, u.created_at, t.institution, t.training_level FROM users u LEFT JOIN trainee_profiles t ON t.user_id = u.id WHERE u.role = 'trainee' AND u.disabled_at IS NULL ORDER BY u.status = 'pending' DESC, u.name")).map((t) => ({ id: t.id, name: t.name, email: t.email, phone: t.phone, status: t.status, verified: !!t.verified, institution: t.institution || "", trainingLevel: t.training_level || "", createdAt: isoUtc(t.created_at) }))));
r.patch("/doctor/trainees/:id", staff, async (req, res) => {
  const st = req.body?.status; const u = await getUser(req.params.id);
  if (!u || u.role !== "trainee" || !["approved", "rejected"].includes(st)) throw new ApiError(400, "Invalid request.");
  await q("UPDATE users SET status = ? WHERE id = ?", [st, u.id]);
  await notify(u.id, st === "approved" ? "Your trainee account was approved. Welcome to the ZarinCare trainee portal." : "Your trainee registration was not approved.", "/trainee");
  res.json({ id: u.id, status: st });
});

export default r;
