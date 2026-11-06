// Date helpers and availability maths shared by the doctor's calendar screens.
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const REASONS = ["Surgery", "Conference", "Hospital duty", "Personal leave", "Emergency", "Holiday", "Vacation", "Other"];
export const SLOT_LENGTHS = [10, 15, 20, 30, 45, 60];

const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => new Date(`${s}T00:00:00`);
export const todayISO = () => iso(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (s, n) => { const d = parse(s.slice(0, 8) + "01"); d.setMonth(d.getMonth() + n); return iso(d); };
export const weekStart = (s) => addDays(s, -((parse(s).getDay() + 6) % 7));
export const monthStart = (s) => s.slice(0, 8) + "01";
export const monthEnd = (s) => { const d = parse(monthStart(s)); d.setMonth(d.getMonth() + 1, 0); return iso(d); };
export const monthGrid = (s) => Array.from({ length: 42 }, (_, i) => addDays(weekStart(monthStart(s)), i));
export const dayName = (s) => DAYS[(parse(s).getDay() + 6) % 7];
export const fmtLong = (s) => parse(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const fmtShort = (s) => parse(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const fmtMonth = (s) => parse(s).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
export const fmtRange = (a, b) => {
  if (a === b) return fmtLong(a);
  const x = parse(a), y = parse(b), mo = (d) => d.toLocaleDateString("en-GB", { month: "short" });
  if (x.getFullYear() !== y.getFullYear()) return `${fmtShort(a)} ${x.getFullYear()} – ${fmtShort(b)} ${y.getFullYear()}`;
  return x.getMonth() === y.getMonth() ? `${x.getDate()} – ${y.getDate()} ${mo(y)} ${y.getFullYear()}` : `${x.getDate()} ${mo(x)} – ${y.getDate()} ${mo(y)} ${y.getFullYear()}`;
};
export const fmt12 = (hm) => { if (!hm) return ""; const [h, m] = hm.split(":").map(Number); return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`; };

// Number of appointment slots a working day yields (used for the live preview in the weekly editor)
export function slotCount(d, mins) {
  if (!d.on || !d.start || !d.end) return 0;
  const m = (t) => { const [h, x] = t.split(":").map(Number); return h * 60 + x; };
  let n = 0;
  for (let t = m(d.start); t + mins <= m(d.end); t += mins) if (!(d.breakStart && d.breakEnd && t < m(d.breakEnd) && t + mins > m(d.breakStart))) n++;
  return n;
}

// State of one center on one date: open | off | blocked
export function centerState(date, center, availability) {
  const ex = availability.exceptions.find((e) => e.from <= date && date <= e.to && (!e.centerId || e.centerId === center.id));
  if (ex) return { center, state: "blocked", exception: ex };
  const w = availability.weekly[center.id];
  const d = w?.days[dayName(date)];
  return d?.on ? { center, state: "open", hours: `${fmt12(d.start)} – ${fmt12(d.end)}`, slots: slotCount(d, w.slotMins) } : { center, state: "off" };
}

// Summary for a date across the chosen centers. status: available | unavailable | off
export function dayInfo(date, availability, filter) {
  const list = availability.centers.filter((c) => filter === "all" || c.id === filter);
  const rows = list.map((c) => centerState(date, c, availability));
  const status = rows.some((r) => r.state === "open") ? "available" : rows.some((r) => r.state === "blocked") ? "unavailable" : "off";
  return { rows, status };
}

// Seed appointments only carry the center name; newer ones also carry centerId.
export const inCenter = (a, filter, centers) => filter === "all" || (filter === "online" ? a.mode === "online" : a.centerId === filter) || a.center === centers.find((c) => c.id === filter)?.name;
