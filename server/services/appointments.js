import { q, one, tx } from "../db.js";
import { signFile } from "./files.js";
import { ApiError, ISO, addDaysISO, isoUtc, label24, nextCode, notify, sqlTime12, todayPK, uid, clean } from "../util.js";
import { ONLINE_ID, getCenter, slotTimes, takenTimes } from "./availability.js";
import { getDoctor, getUser, settingsOf } from "./users.js";
import { cancelMeeting, ensureMeeting, meetingFor, meetingView, rescheduleMeeting, setMeetingStatus } from "./meetings.js";

export const ACTIVE = ["pending", "confirmed", "checked-in", "in-consultation"];
// Valid status transitions, enforced here on the server (the UI only mirrors this).
export const FLOW = { pending: ["confirmed", "cancelled"], confirmed: ["checked-in", "in-consultation", "completed", "cancelled", "no-show"], "checked-in": ["in-consultation", "completed", "cancelled", "no-show"], "in-consultation": ["completed"], completed: [], cancelled: [], "no-show": [] };
const JOINABLE = ["confirmed", "checked-in", "in-consultation"];

const SELECT = `SELECT a.*, d.name AS doctor_name, p.name AS patient_name, p.phone AS patient_phone, p.role AS patient_role, p.photo_file_id AS patient_photo, d.photo_file_id AS doctor_photo,
  m.id AS m_id, m.provider AS m_provider, m.join_url AS m_join_url, m.start_url AS m_start_url, m.passcode AS m_passcode, m.status AS m_status, m.start_at AS m_start_at, m.duration_min AS m_duration
  FROM appointments a JOIN users d ON d.id = a.doctor_id JOIN users p ON p.id = a.patient_id LEFT JOIN meetings m ON m.appointment_id = a.id`;

export function mapAppt(r, view) {
  const m = r.m_id ? { id: r.m_id, provider: r.m_provider, join_url: r.m_join_url, start_url: r.m_start_url, passcode: r.m_passcode, status: r.m_status, start_at: r.m_start_at, duration_min: r.m_duration } : null;
  const host = view === "doctor";
  return {
    id: r.id, doctorId: r.doctor_id, doctorName: r.doctor_name, patientId: r.patient_id, patientName: r.patient_name, patientPhone: host ? r.patient_phone : undefined, patientRole: host ? r.patient_role : undefined, patientPhotoUrl: host && r.patient_photo ? signFile(r.patient_photo, 6 * 3600) : null, doctorPhotoUrl: r.doctor_photo ? signFile(r.doctor_photo, 6 * 3600) : null,
    centerId: r.center_id, center: r.mode === "online" ? "Online (Zoom)" : r.center_name, mode: r.mode === "online" ? "online" : "in_person",
    date: r.appt_date, time: sqlTime12(r.appt_time), durationMin: r.duration_min, type: r.type, notes: r.notes, status: r.status, followUpOf: r.follow_up_of, feeWaived: !!r.fee_waived,
    meeting: meetingView(m, { host, joinable: host || JOINABLE.includes(r.status) }), createdAt: isoUtc(r.created_at),
  };
}
const audit = (conn, id, actorId, action, details = {}) => q("INSERT INTO appointment_events (appointment_id, actor_id, action, details) VALUES (?, ?, ?, ?)", [id, actorId, action, JSON.stringify(details)], conn);

export const listFor = async (who, id) => (await q(`${SELECT} WHERE a.${who === "doctor" ? "doctor_id" : "patient_id"} = ? AND a.deleted_at IS NULL ORDER BY a.appt_date DESC, a.appt_time DESC`, [id])).map((r) => mapAppt(r, who));
export const getRow = (id, conn) => one(`${SELECT} WHERE a.id = ? AND a.deleted_at IS NULL`, [id], conn);

// ---- follow-up policy ----
export async function followUpEligibility(doctorId, patientId) {
  const doctor = await getDoctor(doctorId); if (!doctor) throw new ApiError(400, "Choose a valid doctor.");
  const fee = doctor.profile.fee, pol = settingsOf(doctor.profile).followUp;
  if (!pol.enabled) return { eligible: false, fee, reason: "This doctor does not offer fee-free follow-ups, so the normal consultation fee applies." };
  const since = addDaysISO(todayPK(), -Number(pol.days));
  const prev = await one("SELECT id, appt_date, type FROM appointments WHERE doctor_id = ? AND patient_id = ? AND status = 'completed' AND deleted_at IS NULL AND type <> 'Follow-up' AND appt_date >= ? ORDER BY appt_date DESC, appt_time DESC LIMIT 1", [doctorId, patientId, since]);
  if (!prev) return { eligible: false, fee, reason: `A free follow-up needs a completed consultation with this doctor in the last ${pol.days} days. The normal fee applies.` };
  const [{ n }] = await q("SELECT COUNT(*) AS n FROM appointments WHERE follow_up_of = ? AND status NOT IN ('cancelled','no-show') AND deleted_at IS NULL", [prev.id]);
  if (n >= Number(pol.max)) return { eligible: false, fee, reason: `The free follow-up for your visit on ${prev.appt_date} has already been used. The normal fee applies.`, previous: { id: prev.id, date: prev.appt_date } };
  return { eligible: true, fee: 0, previous: { id: prev.id, date: prev.appt_date, type: prev.type, doctorName: doctor.name }, policy: pol };
}

// ---- create ----
export async function createAppointment({ actor, doctorId, patientId, mode, centerRef, date, time, type = "Consultation", notes = "", override = false, confirm = false }) {
  const doctor = await getDoctor(doctorId); if (!doctor) throw new ApiError(400, "Choose a valid doctor.");
  const patient = await getUser(patientId); if (!patient || !["patient", "trainee"].includes(patient.role)) throw new ApiError(400, "Choose a valid patient.");
  const st = settingsOf(doctor.profile);
  if (actor.role === "trainee" && st.traineeBooking === false) throw new ApiError(403, "Appointment booking is not enabled for trainee accounts.");
  mode = mode === "online" ? "online" : "in_person";
  const center = await getCenter(mode === "online" ? ONLINE_ID : centerRef);
  if (!center || center.active === false) throw new ApiError(400, mode === "online" ? "Online consultations are not available." : "Choose an available center.");
  const t24 = label24(time);
  if (!ISO.test(date || "") || !t24) throw new ApiError(400, "Date and time are required.");
  const today = todayPK(); if (date < today) throw new ApiError(400, "Pick a future date.");
  const nowPK = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi", hour12: false });
  if (date === today && t24 <= nowPK) throw new ApiError(400, "That time has already passed.");
  const { blocked, times, slotMins = 30 } = await slotTimes(doctor.id, center, date);
  if (!override) {
    if (blocked) throw new ApiError(409, "The doctor is not available on that date. Pick another date.");
    if (!times.includes(time)) throw new ApiError(400, "That time is not offered. Pick another time.");
  }
  let fu = null;
  if (type === "Follow-up") fu = await followUpEligibility(doctor.id, patient.id);
  const waived = !!fu?.eligible;
  const fee = Number(doctor.profile.fee) || 3000;
  const status = confirm || st.autoConfirm ? "confirmed" : "pending";

  let id;
  try {
    id = await tx(async (c) => {
      const code = await nextCode(c, "APT");
      await q("INSERT INTO appointments (id, doctor_id, patient_id, center_id, center_name, mode, appt_date, appt_time, duration_min, type, notes, status, follow_up_of, fee_waived, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [code, doctor.id, patient.id, mode === "online" ? null : center.id, mode === "online" ? "" : center.name, mode, date, t24, slotMins, clean(type, 60) || "Consultation", clean(notes, 500), status, waived ? fu.previous.id : null, waived ? 1 : 0, actor.id], c);
      if (!waived && fee > 0) await q("INSERT INTO payments (id, appointment_id, patient_id, doctor_id, service, pay_date, amount, status) VALUES (?,?,?,?,?,?,?, 'unpaid')", [await nextCode(c, "INV"), code, patient.id, doctor.id, clean(type, 60) || "Consultation", date, fee], c);
      await audit(c, code, actor.id, "created", { by: actor.role, mode, date, time, status, followUpOf: waived ? fu.previous.id : null });
      return code;
    });
  } catch (e) { if (e.code === "ER_DUP_ENTRY") throw new ApiError(409, "That slot was just taken. Pick another time."); throw e; }

  const where = mode === "online" ? "online (Zoom)" : center.name;
  if (actor.id === patient.id) await notify(doctor.id, `New appointment request from ${patient.name} on ${date} at ${time} (${where}).`, "/doctor/appointments");
  else await notify(patient.id, `${doctor.name} scheduled an appointment for you on ${date} at ${time} (${where}).`, patientBase(patient) + "/appointments");
  const out = { appointment: null };
  if (status === "confirmed" && mode === "online") Object.assign(out, await tryMeeting(id));
  out.appointment = mapAppt(await getRow(id), actor.role === "doctor" ? "doctor" : "patient");
  out.followUp = fu ? { eligible: fu.eligible, reason: fu.reason, previous: fu.previous } : undefined;
  return out;
}
export const patientBase = (u) => (u.role === "trainee" ? "/trainee" : "/patient");

async function tryMeeting(id, manualUrl) {
  const a = await getRow(id);
  try {
    await ensureMeeting({ kind: "appointment", entityId: id, topic: `ZarinCare consultation: ${a.patient_name} with ${a.doctor_name}`, startAt: `${a.appt_date} ${a.appt_time}`, durationMin: a.duration_min, agenda: `${a.type} (${id})`, manualUrl });
    return {};
  } catch (e) { return { meetingError: e.message, meetingErrorCode: e.extra?.code, meetingStatus: e.status }; }
}
export async function setupMeeting(id, doctorId, manualUrl) {
  const a = await getRow(id); if (!a || a.doctor_id !== doctorId) throw new ApiError(404, "Appointment not found.");
  if (a.mode !== "online") throw new ApiError(400, "Only online appointments have a video meeting.");
  if (!["pending", "confirmed", "checked-in"].includes(a.status)) throw new ApiError(409, "This appointment is closed.");
  const r = await tryMeeting(id, manualUrl); if (r.meetingError) throw new ApiError(r.meetingStatus || 502, r.meetingError, { code: r.meetingErrorCode });
  await audit(null, id, doctorId, "meeting-set", { provider: manualUrl ? "manual" : "zoom" });
  if (a.status !== "pending") await notify(a.patient_id, `Your online consultation ${id} on ${a.appt_date} at ${sqlTime12(a.appt_time)} has a meeting link. Open your appointments to join.`, patientBaseOf(a.patient_role) + "/appointments");
  return mapAppt(await getRow(id), "doctor");
}
const patientBaseOf = (role) => (role === "trainee" ? "/trainee" : "/patient");

// ---- status changes ----
export async function setStatus(id, to, actor) {
  const a = await getRow(id); if (!a) throw new ApiError(404, "Appointment not found.");
  const owns = actor.role === "doctor" ? a.doctor_id === actor.id : a.patient_id === actor.id;
  if (!owns) throw new ApiError(404, "Appointment not found.");
  if (actor.role !== "doctor" && !(to === "cancelled" && ["pending", "confirmed"].includes(a.status))) throw new ApiError(403, "You can only cancel an upcoming appointment.");
  if (!FLOW[a.status]?.includes(to)) throw new ApiError(409, `A ${a.status} appointment cannot be changed to ${to}.`);
  await tx(async (c) => { await q("UPDATE appointments SET status = ? WHERE id = ?", [to, id], c); await audit(c, id, actor.id, `status:${to}`, { from: a.status }); });
  const out = {};
  if (a.mode === "online") {
    if (to === "confirmed") Object.assign(out, await tryMeeting(id));
    if (to === "cancelled") out.warning = (await cancelMeeting("appointment", id)).warning;
    if (["completed", "no-show"].includes(to)) await setMeetingStatus("appointment", id, "ended");
    if (to === "in-consultation") await setMeetingStatus("appointment", id, "live");
  }
  if (actor.role === "doctor") await notify(a.patient_id, `Your appointment ${id} is ${to === "cancelled" ? "declined" : to}.`, patientBaseOf(a.patient_role) + "/appointments");
  else await notify(a.doctor_id, `${a.patient_name} cancelled ${id}.`, "/doctor/appointments");
  out.appointment = mapAppt(await getRow(id), actor.role === "doctor" ? "doctor" : "patient");
  return out;
}

// ---- postpone (doctor) ----
export async function postpone(id, actor, { date, time, override = false }) {
  const a = await getRow(id); if (!a || a.doctor_id !== actor.id) throw new ApiError(404, "Appointment not found.");
  if (!["pending", "confirmed"].includes(a.status)) throw new ApiError(409, "Only pending or confirmed appointments can be postponed.");
  const t24 = label24(time); if (!ISO.test(date || "") || !t24) throw new ApiError(400, "Choose the new date and time.");
  const today = todayPK(); if (date < today) throw new ApiError(400, "Pick a future date.");
  const center = await getCenter(a.mode === "online" ? ONLINE_ID : a.center_id || a.center_name);
  if (!override) {
    if (!center) throw new ApiError(400, "This appointment's center no longer exists. Tick 'ignore availability' to move it anyway.");
    const { blocked, times } = await slotTimes(actor.id, center, date);
    if (blocked) throw new ApiError(409, "You are marked unavailable on that date.");
    if (!times.includes(time)) throw new ApiError(400, "That time is not one of your bookable slots.");
    if ((await takenTimes(actor.id, date, undefined, id)).includes(time)) throw new ApiError(409, "That slot is already booked.");
  }
  const from = { date: a.appt_date, time: sqlTime12(a.appt_time) };
  try {
    await tx(async (c) => {
      await q("UPDATE appointments SET appt_date = ?, appt_time = ? WHERE id = ?", [date, t24, id], c);
      await q("UPDATE payments SET pay_date = ? WHERE appointment_id = ?", [date, id], c);
      await audit(c, id, actor.id, "postponed", { from, to: { date, time } });
    });
  } catch (e) { if (e.code === "ER_DUP_ENTRY") throw new ApiError(409, "That slot is already booked."); throw e; }
  const out = {};
  if (a.mode === "online") out.warning = (await rescheduleMeeting("appointment", id, { topic: `ZarinCare consultation: ${a.patient_name} with ${a.doctor_name}`, startAt: `${date} ${t24}`, durationMin: a.duration_min })).warning;
  await notify(a.patient_id, `Your appointment ${id} was moved from ${from.date} ${from.time} to ${date} ${time}.`, patientBaseOf(a.patient_role) + "/appointments");
  out.appointment = mapAppt(await getRow(id), "doctor");
  return out;
}

// ---- delete (soft; the audit trail stays) ----
export async function removeAppointment(id, actor) {
  const a = await getRow(id); if (!a || a.doctor_id !== actor.id) throw new ApiError(404, "Appointment not found.");
  if (!["pending", "cancelled", "no-show"].includes(a.status)) throw new ApiError(409, "Cancel this appointment before deleting it. Completed visits are kept in the medical history.");
  const pay = await one("SELECT status FROM payments WHERE appointment_id = ?", [id]);
  if (pay && pay.status !== "unpaid") throw new ApiError(409, "This appointment has a payment on record. Keep it as cancelled instead of deleting.");
  const warning = a.mode === "online" ? (await cancelMeeting("appointment", id, { remove: true })).warning : undefined;
  await tx(async (c) => { await q("DELETE FROM payments WHERE appointment_id = ? AND status = 'unpaid'", [id], c); await q("UPDATE appointments SET deleted_at = UTC_TIMESTAMP() WHERE id = ?", [id], c); await audit(c, id, actor.id, "deleted", { status: a.status }); });
  if (a.status === "pending") await notify(a.patient_id, `Your appointment request ${id} was removed by the clinic.`, patientBaseOf(a.patient_role) + "/appointments");
  return { ok: true, warning };
}
export { meetingFor, uid };
