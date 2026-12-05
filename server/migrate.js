// Usage:  node migrate.js                 create/upgrade the MySQL schema
//         node migrate.js --seed          + demo accounts and default centers (only into an empty database)
//         node migrate.js --import-json   + import accounts and data from the old data/app.json and data/db.json files
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applySchema, pool, q, one } from "./db.js";
import { label24 } from "./util.js";
import { seedCenters, seedDemo } from "./seed.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const readJson = (f) => { const p = path.join(here, "data", f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null; };
const dt = (iso) => (iso ? new Date(iso).toISOString().slice(0, 19).replace("T", " ") : null);
const dateOnly = (s) => (s ? String(s).slice(0, 10) : null);

export async function importLegacy(log = console.log) {
  const app = readJson("app.json"), site = readJson("db.json");
  if (!app && !site) { log("No data/app.json or data/db.json found - nothing to import."); return; }
  const n = { users: 0, appointments: 0, payments: 0, other: 0, skipped: 0 };
  const userIds = new Set((await q("SELECT id FROM users")).map((u) => u.id));

  for (const c of site?.centers || []) { await q("INSERT IGNORE INTO centers (id, name, city, address, map_query, phone, active, schedule) VALUES (?,?,?,?,?,?,?,?)", [c.id, c.name, c.city || "", c.address, c.mapQuery || c.name, c.phone || "", c.active === false ? 0 : 1, JSON.stringify(c.schedule || [])]); n.other++; }
  for (const t of site?.testimonials || []) { await q("INSERT IGNORE INTO testimonials (id, name, procedure_name, rating, comment, status, featured, created_at) VALUES (?,?,?,?,?,?,?,?)", [t.id, t.name, t.procedure || "Patient", t.rating || 5, t.comment, ["approved", "rejected", "pending"].includes(t.status) ? t.status : "approved", t.featured ? 1 : 0, dt(t.createdAt) || dt(new Date())]); n.other++; }

  for (const u of app?.users || []) {
    if (userIds.has(u.id) || !["patient", "doctor"].includes(u.role)) { n.skipped++; continue; }
    try {
      await q("INSERT INTO users (id, role, name, email, phone, password_hash, verified, status, pmdc, specialization, hospital, kyc, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", [u.id, u.role, u.name, u.email, u.phone, u.passwordHash, u.verified ? 1 : 0, ["pending", "approved", "rejected"].includes(u.status) ? u.status : "approved", u.pmdc || null, u.specialization || null, u.hospital || null, u.kyc ? JSON.stringify(u.kyc) : null, dt(u.createdAt) || dt(new Date())]);
      const p = u.profile || {};
      if (u.role === "patient") await q("INSERT INTO patient_profiles (user_id, dob, gender, address, city, blood_group, allergies, conditions, emergency_name, emergency_phone, notify) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [u.id, p.dob || null, p.gender || null, p.address || null, p.city || null, p.bloodGroup || null, p.allergies || null, p.conditions || null, p.emergencyName || null, p.emergencyPhone || null, p.notify ? JSON.stringify(p.notify) : null]);
      else {
        await q("INSERT INTO doctor_profiles (user_id, fee, education, experience, workplace, location, bio, settings, certificates, gallery) VALUES (?,?,?,?,?,?,?,?,?,?)", [u.id, p.fee ?? 3000, p.education || null, p.experience || null, p.workplace || null, p.location || null, p.bio || null, JSON.stringify(p.settings || {}), JSON.stringify(p.certificates || []), JSON.stringify(p.gallery || [])]);
        for (const [cid, w] of Object.entries(p.availability?.weekly || {})) await q("INSERT IGNORE INTO availability_weekly (doctor_id, center_id, slot_mins, days) VALUES (?,?,?,?)", [u.id, cid, w.slotMins || 30, JSON.stringify(w.days || {})]);
        for (const e of p.availability?.exceptions || []) await q("INSERT IGNORE INTO time_off (id, doctor_id, center_id, from_date, to_date, reason, note) VALUES (?,?,?,?,?,?,?)", [e.id, u.id, e.centerId || null, e.from, e.to, e.reason, e.note || ""]);
      }
      userIds.add(u.id); n.users++;
    } catch (e) { n.skipped++; log(`  skipped user ${u.email}: ${e.message}`); }
  }

  const counters = {}; const bump = (id) => { const m = /^([A-Z]+)-(\d{4})-(\d+)$/.exec(id || ""); if (m) { const k = `${m[1]}|${m[2]}`; counters[k] = Math.max(counters[k] || 0, Number(m[3])); } };
  for (const a of app?.appointments || []) {
    const t = label24(a.time);
    if (!userIds.has(a.doctorId) || !userIds.has(a.patientId) || !t) { n.skipped++; continue; }
    try {
      const status = ["pending", "confirmed", "completed", "cancelled", "no-show"].includes(a.status) ? a.status : "pending";
      const known = a.centerId && (await one("SELECT 1 FROM centers WHERE id = ?", [a.centerId]));
      await q("INSERT INTO appointments (id, doctor_id, patient_id, center_id, center_name, mode, appt_date, appt_time, type, notes, status, created_at) VALUES (?,?,?,?,?, 'in_person', ?,?,?,?,?,?)", [a.id, a.doctorId, a.patientId, known ? a.centerId : null, a.center || "", dateOnly(a.date), t, a.type || "Consultation", a.notes || "", status, dt(a.createdAt) || dt(new Date())]);
      bump(a.id); n.appointments++;
    } catch (e) { n.skipped++; log(`  skipped appointment ${a.id}: ${e.message}`); }
  }
  for (const p of app?.payments || []) {
    if (!userIds.has(p.patientId) || !userIds.has(p.doctorId)) { n.skipped++; continue; }
    const hasAppt = p.appointmentId && (await one("SELECT 1 FROM appointments WHERE id = ?", [p.appointmentId]));
    try { await q("INSERT INTO payments (id, appointment_id, patient_id, doctor_id, service, pay_date, amount, status, method, txn_id, paid_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [p.id, hasAppt ? p.appointmentId : null, p.patientId, p.doctorId, p.service || "Consultation", dateOnly(p.date), p.amount, p.status || "unpaid", p.method || null, p.txnId || null, dt(p.paidAt)]); bump(p.id); n.payments++; } catch (e) { n.skipped++; }
  }
  for (const x of app?.records || []) if (userIds.has(x.patientId)) { await q("INSERT IGNORE INTO records (id, patient_id, doctor_id, type, rec_date, diagnosis, treatment, notes) VALUES (?,?,?,?,?,?,?,?)", [x.id, x.patientId, x.doctorId || null, x.type || "Consultation", dateOnly(x.date), x.diagnosis || null, x.treatment || null, x.notes || null]); n.other++; }
  for (const x of app?.prescriptions || []) if (userIds.has(x.patientId)) { await q("INSERT IGNORE INTO prescriptions (id, patient_id, medicine, dosage, frequency, duration, rx_date, doctor_name, status) VALUES (?,?,?,?,?,?,?,?,?)", [x.id, x.patientId, x.medicine, x.dosage || null, x.frequency || null, x.duration || null, dateOnly(x.date), x.doctor || null, x.status || "Active"]); n.other++; }
  for (const x of app?.tests || []) if (userIds.has(x.patientId)) { await q("INSERT IGNORE INTO tests (id, patient_id, name, test_date, status, result) VALUES (?,?,?,?,?,?)", [x.id, x.patientId, x.name, dateOnly(x.date), x.status || null, x.result || null]); n.other++; }
  for (const x of app?.notifications || []) if (userIds.has(x.userId)) { await q("INSERT IGNORE INTO notifications (id, user_id, text, link, is_read, created_at) VALUES (?,?,?,?,?,?)", [x.id, x.userId, x.text, x.link || "", x.read ? 1 : 0, dt(x.createdAt) || dt(new Date())]); n.other++; }
  for (const [k, v] of Object.entries(counters)) { const [name, yr] = k.split("|"); await q("INSERT INTO counters (name, yr, value) VALUES (?,?,?) ON DUPLICATE KEY UPDATE value = GREATEST(value, VALUES(value))", [name, Number(yr), v]); }
  log(`Imported: ${n.users} accounts, ${n.appointments} appointments, ${n.payments} payments, ${n.other} other rows (${n.skipped} skipped).`);
  return n;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flags = process.argv.slice(2);
  try {
    await applySchema(); console.log("Schema is up to date.");
    if (flags.includes("--import-json")) await importLegacy();
    if (flags[0] === "--create-admin") {
      const [, email, phone, name, password] = flags; const { default: bcrypt } = await import("bcryptjs"); const { uid } = await import("./util.js");
      if (!email || !phone || !name || !password) throw new Error("Usage: node migrate.js --create-admin <email> <phone +923XXXXXXXXX> <name> <password>");
      await q("INSERT INTO users (id, role, name, email, phone, password_hash, verified, status) VALUES (?, 'admin', ?, ?, ?, ?, 1, 'approved')", [uid("u_"), name, email.toLowerCase(), phone, bcrypt.hashSync(password, 10)]);
      console.log(`Admin ${email} created.`);
    }
    if (flags.includes("--seed")) {
      if (process.env.NODE_ENV === "production") throw new Error("Demo data cannot be seeded in production.");
      await seedCenters();
      console.log((await seedDemo()) ? "Demo data created." : "Database already has accounts - demo data skipped.");
    }
  } catch (e) { console.error("Migration failed:", e.message); process.exitCode = 1; }
  await pool.end();
}
