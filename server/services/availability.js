import { q, one, tx } from "../db.js";
import { HM, ISO, ApiError, j, label24, sqlTime12, to12, toMin, uid } from "../util.js";

export const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const JS_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const REASONS = ["Surgery", "Conference", "Hospital duty", "Personal leave", "Emergency", "Holiday", "Vacation", "Other"];
export const SLOT_LENGTHS = [10, 15, 20, 30, 45, 60];
export const ONLINE_ID = "online";
// Zoom consultations are modelled as a virtual "center" so hours, time off and slots use one engine.
export const ONLINE = { id: ONLINE_ID, name: "Online consultation (Zoom)", city: "", address: "", mapQuery: "", phone: "", active: true, schedule: [], virtual: true };

export const mapCenter = (r) => ({ id: r.id, name: r.name, city: r.city, address: r.address, mapQuery: r.map_query, phone: r.phone, active: !!r.active, schedule: j(r.schedule, []), latitude: r.latitude == null ? null : Number(r.latitude), longitude: r.longitude == null ? null : Number(r.longitude) });
export const listCenters = async ({ all = false } = {}) => (await q(`SELECT * FROM centers ${all ? "" : "WHERE active = 1"} ORDER BY created_at, id`)).map(mapCenter);
export async function getCenter(ref) { if (ref === ONLINE_ID) return ONLINE; const r = ref && await one("SELECT * FROM centers WHERE id = ? OR name = ?", [ref, ref]); return r ? mapCenter(r) : null; }

const to24 = (h, mi, ap) => `${String((+h % 12) + (/pm/i.test(ap) ? 12 : 0)).padStart(2, "0")}:${mi}`;
const offDay = { on: false, start: "09:00", end: "14:00", breakStart: "", breakEnd: "" };
const timeValue = (value) => value == null ? "" : String(value).slice(0, 5);
export function weeklyDaysFromRows(rows) {
  return Object.fromEntries(rows.map((row) => [row.weekday, {
    on: !!row.is_open,
    start: timeValue(row.start_time) || offDay.start,
    end: timeValue(row.end_time) || offDay.end,
    breakStart: timeValue(row.break_start),
    breakEnd: timeValue(row.break_end),
  }]));
}
export function availabilityDayRows(days) {
  return WEEK.map((weekday) => {
    const day = days[weekday];
    return {
      weekday,
      isOpen: day.on ? 1 : 0,
      start: HM.test(day.start || "") ? day.start : null,
      end: HM.test(day.end || "") ? day.end : null,
      breakStart: HM.test(day.breakStart || "") ? day.breakStart : null,
      breakEnd: HM.test(day.breakEnd || "") ? day.breakEnd : null,
    };
  });
}
function derivedDay(row) {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)\s*[-\u2013]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(row?.hours || "");
  return m ? { on: true, start: to24(m[1], m[2], m[3]), end: to24(m[4], m[5], m[6]), breakStart: "", breakEnd: "" } : { ...offDay };
}
// Saved hours win; until the doctor saves, a center falls back to the timings listed on the center itself.
export async function weeklyFor(doctorId, center) {
  const [saved, normalized] = await Promise.all([
    one("SELECT slot_mins, days FROM availability_weekly WHERE doctor_id = ? AND center_id = ?", [doctorId, center.id]),
    q("SELECT weekday, is_open, start_time, end_time, break_start, break_end FROM availability_weekly_days WHERE doctor_id = ? AND center_id = ?", [doctorId, center.id]),
  ]);
  const sd = normalized.length ? weeklyDaysFromRows(normalized) : saved ? j(saved.days, {}) : {};
  const days = Object.fromEntries(WEEK.map((d) => [d, { ...derivedDay(center.schedule?.find((r) => r.day === d)), ...(sd[d] || {}) }]));
  return { source: saved ? "saved" : "center-hours", slotMins: saved?.slot_mins || 30, days };
}

export const dayOf = (date) => JS_DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
export const blockedBy = (doctorId, date, centerId) => one("SELECT * FROM time_off WHERE doctor_id = ? AND from_date <= ? AND to_date >= ? AND (center_id IS NULL OR center_id = ?) LIMIT 1", [doctorId, date, date, centerId]);

export async function slotTimes(doctorId, center, date) {
  if (await blockedBy(doctorId, date, center.id)) return { blocked: true, times: [] };
  const w = await weeklyFor(doctorId, center), d = w.days[dayOf(date)];
  if (!d.on) return { blocked: false, times: [] };
  const end = toMin(d.end), bs = d.breakStart ? toMin(d.breakStart) : null, be = d.breakEnd ? toMin(d.breakEnd) : null;
  const times = [];
  for (let t = toMin(d.start); t + w.slotMins <= end; t += w.slotMins) if (!(bs != null && be != null && t < be && t + w.slotMins > bs)) times.push(to12(t));
  return { blocked: false, times, slotMins: w.slotMins };
}
export const takenTimes = async (doctorId, date, conn, exceptId = null) =>
  (await q("SELECT appt_time FROM appointments WHERE doctor_id = ? AND appt_date = ? AND status NOT IN ('cancelled','no-show') AND deleted_at IS NULL AND id <> ?", [doctorId, date, exceptId || ""], conn)).map((r) => sqlTime12(r.appt_time));

// ---- doctor-facing editors ----
export async function availabilityFor(doctorId) {
  const list = [...(await listCenters()), ONLINE];
  const weekly = Object.fromEntries(await Promise.all(list.map(async (c) => [c.id, await weeklyFor(doctorId, c)])));
  const ex = await q("SELECT * FROM time_off WHERE doctor_id = ? ORDER BY from_date", [doctorId]);
  return { centers: list.map((c) => ({ id: c.id, name: c.name, virtual: !!c.virtual })), weekly, exceptions: ex.map((e) => ({ id: e.id, from: e.from_date, to: e.to_date, reason: e.reason, note: e.note, centerId: e.center_id, createdAt: e.created_at })) };
}
export async function saveWeekly(doctorId, centerId, { days = {}, slotMins }) {
  const c = await getCenter(centerId); if (!c) throw new ApiError(404, "Center not found.");
  if (!SLOT_LENGTHS.includes(Number(slotMins))) throw new ApiError(400, "Choose a valid appointment length.");
  const clean = {};
  for (const name of WEEK) {
    const d = days[name]; if (!d) throw new ApiError(400, `Missing ${name}.`);
    const x = { on: !!d.on, start: d.start, end: d.end, breakStart: d.breakStart || "", breakEnd: d.breakEnd || "" };
    if (x.on) {
      if (!HM.test(x.start) || !HM.test(x.end) || toMin(x.start) >= toMin(x.end)) throw new ApiError(400, `${name}: the end time must be after the start time.`);
      if ((x.breakStart || x.breakEnd) && (!HM.test(x.breakStart) || !HM.test(x.breakEnd) || toMin(x.breakStart) >= toMin(x.breakEnd) || toMin(x.breakStart) < toMin(x.start) || toMin(x.breakEnd) > toMin(x.end))) throw new ApiError(400, `${name}: the break must sit inside working hours.`);
    }
    clean[name] = x;
  }
  const rows = availabilityDayRows(clean);
  await tx(async (conn) => {
    await q("INSERT INTO availability_weekly (doctor_id, center_id, slot_mins, days) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE slot_mins = VALUES(slot_mins), days = VALUES(days)", [doctorId, c.id, Number(slotMins), JSON.stringify(clean)], conn);
    await q("DELETE FROM availability_weekly_days WHERE doctor_id = ? AND center_id = ?", [doctorId, c.id], conn);
    const values = rows.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
    const params = rows.flatMap((row) => [doctorId, c.id, row.weekday, row.isOpen, row.start, row.end, row.breakStart, row.breakEnd]);
    await q(`INSERT INTO availability_weekly_days (doctor_id, center_id, weekday, is_open, start_time, end_time, break_start, break_end) VALUES ${values}`, params, conn);
  });
  return weeklyFor(doctorId, c);
}
export async function addTimeOff(doctorId, { from, to, reason, note = "", centerId = null }) {
  if (!ISO.test(from || "") || !ISO.test(to || "") || from > to) throw new ApiError(400, "Choose a valid date range.");
  if ((new Date(to) - new Date(from)) / 864e5 > 366) throw new ApiError(400, "A time-off period can be at most one year.");
  if (!REASONS.includes(reason)) throw new ApiError(400, "Choose a reason.");
  if (reason === "Other" && String(note).trim().length < 3) throw new ApiError(400, "Add a short note when the reason is Other.");
  if (centerId && !(await getCenter(centerId))) throw new ApiError(400, "Center not found.");
  const id = uid("ex_");
  await q("INSERT INTO time_off (id, doctor_id, center_id, from_date, to_date, reason, note) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, doctorId, centerId || null, from, to, reason, String(note).trim().slice(0, 200)]);
  const [{ n }] = await q(`SELECT COUNT(*) AS n FROM appointments WHERE doctor_id = ? AND status IN ('pending','confirmed') AND deleted_at IS NULL AND appt_date BETWEEN ? AND ? AND (? IS NULL OR center_id = ? OR (? = 'online' AND mode = 'online'))`, [doctorId, from, to, centerId, centerId, centerId]);
  return { exception: { id, from, to, reason, note: String(note).trim().slice(0, 200), centerId: centerId || null }, affectedAppointments: n };
}
export const removeTimeOff = async (doctorId, id) => { const r = await q("DELETE FROM time_off WHERE id = ? AND doctor_id = ?", [id, doctorId]); if (!r.affectedRows) throw new ApiError(404, "Not found."); };
export { label24 };
