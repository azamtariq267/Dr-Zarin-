import { Router } from "express";
import { q, one } from "../db.js";
import { requireAuth } from "../auth.js";
import { ApiError, clean, isoUtc, notify, todayPK } from "../util.js";
import { createAppointment, followUpEligibility, listFor, mapAppt, getRow, setStatus } from "../services/appointments.js";
import { settingsOf, getUser, publicUser } from "../services/users.js";
import { j } from "../util.js";

// Patients and trainees share these endpoints: a trainee books and pays exactly like a patient.
const r = Router();
const pat = requireAuth(["patient", "trainee"]);
const anyRole = requireAuth(["patient", "trainee", "admin"]);

const mapPay = (p, extra = {}) => ({ id: p.id, appointmentId: p.appointment_id, patientId: p.patient_id, patientName: p.patient_name, doctorId: p.doctor_id, service: p.service, date: p.pay_date, amount: p.amount, status: p.status, method: p.method, txnId: p.txn_id, paidAt: isoUtc(p.paid_at), ...extra });
const PAY = "SELECT p.*, u.name AS patient_name FROM payments p JOIN users u ON u.id = p.patient_id";

r.get("/patient/overview", pat, async (req, res) => {
  const id = req.user.id;
  const all = await listFor("patient", id);
  const upcoming = all.filter((a) => ["pending", "confirmed", "checked-in", "in-consultation"].includes(a.status) && a.date >= todayPK()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 3);
  const [{ rx }] = await q("SELECT COUNT(*) AS rx FROM prescriptions WHERE patient_id = ? AND status = 'Active'", [id]);
  const [{ tests }] = await q("SELECT COUNT(*) AS tests FROM tests WHERE patient_id = ?", [id]);
  const [{ due }] = await q("SELECT COUNT(*) AS due FROM payments WHERE patient_id = ? AND status = 'unpaid'", [id]);
  res.json({ upcoming, counts: { appointments: all.length, prescriptions: rx, tests, due }, prescriptions: (await q("SELECT * FROM prescriptions WHERE patient_id = ? ORDER BY rx_date DESC LIMIT 3", [id])).map(mapRx) });
});

r.get("/patient/appointments", pat, async (req, res) => res.json(await listFor("patient", req.user.id)));
r.get("/patient/follow-up", pat, async (req, res) => res.json(await followUpEligibility(String(req.query.doctorId || ""), req.user.id)));
r.post("/patient/appointments", pat, async (req, res) => {
  const b = req.body || {};
  const out = await createAppointment({ actor: req.user, doctorId: b.doctorId, patientId: req.user.id, mode: b.mode, centerRef: b.centerId || b.center, date: b.date, time: b.time, type: b.type, notes: b.notes });
  res.status(201).json({ ...out.appointment, meetingError: out.meetingError, followUp: out.followUp });
});
r.post("/patient/appointments/:id/cancel", pat, async (req, res) => {
  const out = await setStatus(req.params.id, "cancelled", req.user);
  res.json({ ...out.appointment, warning: out.warning });
});

const mapRx = (p) => ({ id: p.id, patientId: p.patient_id, medicine: p.medicine, dosage: p.dosage, frequency: p.frequency, duration: p.duration, date: p.rx_date, doctor: p.doctor_name, status: p.status });
r.get("/patient/records", pat, async (req, res) => res.json((await q("SELECT * FROM records WHERE patient_id = ? ORDER BY rec_date DESC", [req.user.id])).map((x) => ({ id: x.id, patientId: x.patient_id, doctorId: x.doctor_id, type: x.type, date: x.rec_date, diagnosis: x.diagnosis, treatment: x.treatment, notes: x.notes }))));
r.get("/patient/prescriptions", pat, async (req, res) => res.json((await q("SELECT * FROM prescriptions WHERE patient_id = ? ORDER BY rx_date DESC", [req.user.id])).map(mapRx)));
r.get("/patient/tests", pat, async (req, res) => res.json((await q("SELECT * FROM tests WHERE patient_id = ? ORDER BY test_date DESC", [req.user.id])).map((x) => ({ id: x.id, patientId: x.patient_id, name: x.name, date: x.test_date, status: x.status, result: x.result }))));

r.get("/patient/payments", pat, async (req, res) => {
  const rows = await q(`${PAY} WHERE p.patient_id = ? ORDER BY p.created_at DESC, p.id DESC`, [req.user.id]);
  const docs = {}; const out = [];
  for (const p of rows) { if (!(p.doctor_id in docs)) docs[p.doctor_id] = settingsOf({ settings: j((await one("SELECT settings FROM doctor_profiles WHERE user_id = ?", [p.doctor_id]))?.settings, {}) }).accounts || {}; out.push(mapPay(p, { accounts: docs[p.doctor_id] })); }
  res.json(out);
});
r.post("/patient/payments/:id/pay", pat, async (req, res) => {
  const p = await one(`${PAY} WHERE p.id = ? AND p.patient_id = ?`, [req.params.id, req.user.id]);
  const { method, txnId = "" } = req.body || {};
  if (!p || p.status !== "unpaid") throw new ApiError(400, "This invoice cannot be paid.");
  if (!["jazzcash", "easypaisa", "bank", "card"].includes(method) || String(txnId).trim().length < 4) throw new ApiError(400, "Choose a method and enter the transaction ID.");
  await q("UPDATE payments SET method = ?, txn_id = ?, status = 'verifying', paid_at = UTC_TIMESTAMP() WHERE id = ?", [method, clean(txnId, 60), p.id]);
  await notify(p.doctor_id, `${p.patient_name} submitted payment for ${p.id} (${method}, ${clean(txnId, 60)}). Please confirm.`, "/doctor/payments");
  res.json(mapPay(await one(`${PAY} WHERE p.id = ?`, [p.id])));
});

r.put("/patient/profile", anyRole, async (req, res) => {
  const { name, profile = {} } = req.body || {};
  const u = req.user;
  if (String(name || "").trim().length >= 3) await q("UPDATE users SET name = ? WHERE id = ?", [name.trim().slice(0, 120), u.id]);
  if (u.role === "patient") {
    const map = { dob: "dob", gender: "gender", address: "address", city: "city", bloodGroup: "blood_group", allergies: "allergies", conditions: "conditions", emergencyName: "emergency_name", emergencyPhone: "emergency_phone" };
    const sets = [], vals = [];
    for (const [k, col] of Object.entries(map)) if (k in profile) { sets.push(`${col} = ?`); vals.push(clean(profile[k], 255)); }
    if ("notify" in profile) { sets.push("notify = ?"); vals.push(JSON.stringify(profile.notify ?? null)); }
    if (sets.length) await q(`UPDATE patient_profiles SET ${sets.join(", ")} WHERE user_id = ?`, [...vals, u.id]);
  } else if (u.role === "trainee") {
    if ("institution" in profile) await q("UPDATE trainee_profiles SET institution = ? WHERE user_id = ?", [clean(profile.institution, 190), u.id]);
    if ("trainingLevel" in profile) await q("UPDATE trainee_profiles SET training_level = ? WHERE user_id = ?", [clean(profile.trainingLevel, 80), u.id]);
  }
  res.json(publicUser(await getUser(u.id)));
});

export default r;
