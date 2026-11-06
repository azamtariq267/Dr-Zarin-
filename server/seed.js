import bcrypt from "bcryptjs";
import { q, one, tx } from "./db.js";
import { addDaysISO, nextCode, todayPK } from "./util.js";

const DEFAULT_CENTERS = [
  { id: "kth", name: "Khyber Teaching Hospital", city: "Peshawar", address: "University Road, Peshawar, Pakistan", mapQuery: "Khyber Teaching Hospital Peshawar", phone: "+92 333 9414477", schedule: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => ({ day, hours: ["Monday", "Tuesday", "Wednesday", "Friday"].includes(day) ? "9:00 AM - 2:00 PM" : day === "Thursday" ? "By Appointment" : "Closed", type: ["Monday", "Tuesday", "Wednesday", "Friday"].includes(day) ? "Consultation" : day === "Thursday" ? "Elective Surgery" : "Closed" })) },
  { id: "northwest-general", name: "Northwest General Hospital & Research Center", city: "Peshawar", address: "Hayatabad, Peshawar, Pakistan", mapQuery: "Northwest General Hospital & Research Center Peshawar", phone: "+92 91 111 593 383", schedule: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => ({ day, hours: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].includes(day) ? "4:00 PM - 7:00 PM" : "Closed", type: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].includes(day) ? "Consultation" : "Closed" })) },
];
const online = (on) => Object.fromEntries(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d) => [d, { on: on.includes(d), start: "18:00", end: "20:00", breakStart: "", breakEnd: "" }]));

export async function seedCenters() {
  if ((await q("SELECT 1 FROM centers LIMIT 1")).length) return;
  for (const c of DEFAULT_CENTERS) await q("INSERT INTO centers (id, name, city, address, map_query, phone, active, schedule) VALUES (?,?,?,?,?,?,1,?)", [c.id, c.name, c.city, c.address, c.mapQuery, c.phone, JSON.stringify(c.schedule)]);
}

export async function seedDemo() {
  if (await one("SELECT 1 FROM users LIMIT 1")) return false;
  const h = (p) => bcrypt.hashSync(p, 10), today = todayPK(), d = (n) => addDaysISO(today, n);
  await tx(async (c) => {
    const U = (id, role, name, email, phone, pw, extra = {}) => q("INSERT INTO users (id, role, name, email, phone, password_hash, verified, status, pmdc, specialization, hospital) VALUES (?,?,?,?,?,?,1,'approved',?,?,?)", [id, role, name, email, phone, h(pw), extra.pmdc || null, extra.spec || null, extra.hospital || null], c);
    await U("u_doctor_zarin", "doctor", "Prof. Dr. Muhammad Zarin", "doctor@zarincare.pk", "+923339414477", "Doctor@123", { pmdc: "12345-P", spec: "General, Laparoscopic & Bariatric Surgeon", hospital: "Khyber Teaching Hospital" });
    await q("INSERT INTO doctor_profiles (user_id, fee, education, experience, workplace, location, bio, settings) VALUES (?,?,?,?,?,?,?,?)", ["u_doctor_zarin", 3000, "MBBS, FCPS (Surgery), FMAS (India), Advanced Laparoscopy Fellowship (Strasbourg)", "19+ years", "Khyber Teaching Hospital, Peshawar", "Peshawar, Pakistan", "", JSON.stringify({ autoConfirm: false, accounts: { easypaisa: { title: "Prof. Dr. Muhammad Zarin", number: "0333 9414477" } }, traineeBooking: true, followUp: { enabled: true, days: 30, max: 1 } })], c);
    await q("INSERT INTO availability_weekly (doctor_id, center_id, slot_mins, days) VALUES (?, 'online', 30, ?)", ["u_doctor_zarin", JSON.stringify(online(["Monday", "Tuesday", "Wednesday", "Thursday"]))], c);
    await U("u_patient_demo", "patient", "Ahmed Khan", "patient@zarincare.pk", "+923001234567", "Patient@123");
    await q("INSERT INTO patient_profiles (user_id, dob, gender, city, blood_group, allergies) VALUES (?,?,?,?,?,?)", ["u_patient_demo", "1990-05-12", "Male", "Peshawar", "B+", "None"], c);
    await U("u_admin_demo", "admin", "Site Administrator", "admin@zarincare.pk", "+923331112233", "Admin@12345");
    await U("u_trainee_demo", "trainee", "Dr. Sara Ali", "trainee@zarincare.pk", "+923007654321", "Trainee@123");
    await q("INSERT INTO trainee_profiles (user_id, institution, training_level) VALUES (?,?,?)", ["u_trainee_demo", "Lady Reading Hospital, Peshawar", "Surgical resident"], c);

    const appt = async (date, time, status, type, center, centerName) => {
      const id = await nextCode(c, "APT");
      await q("INSERT INTO appointments (id, doctor_id, patient_id, center_id, center_name, mode, appt_date, appt_time, type, status, created_by) VALUES (?,?,?,?,?,'in_person',?,?,?,?,?)", [id, "u_doctor_zarin", "u_patient_demo", center, centerName, date, time, type, status, "u_patient_demo"], c);
      return id;
    };
    const done = await appt(d(-12), "10:00:00", "completed", "Consultation", "kth", "Khyber Teaching Hospital");
    await appt(d(-3), "09:00:00", "completed", "Consultation", "kth", "Khyber Teaching Hospital");
    const pay = await nextCode(c, "INV");
    await q("INSERT INTO payments (id, appointment_id, patient_id, doctor_id, service, pay_date, amount, status, method, txn_id, paid_at) VALUES (?,?,?,?,?,?,?,'paid','easypaisa','TX1001', UTC_TIMESTAMP())", [pay, done, "u_patient_demo", "u_doctor_zarin", "Consultation", d(-12), 3000], c);
    await q("INSERT INTO records (id, patient_id, doctor_id, type, rec_date, diagnosis, treatment, notes) VALUES ('r1','u_patient_demo','u_doctor_zarin','Consultation',?, 'Symptomatic gallstones', 'Laparoscopic cholecystectomy advised', 'Pre-operative assessment completed.')", [d(-12)], c);
    await q("INSERT INTO prescriptions (id, patient_id, medicine, dosage, frequency, duration, rx_date, doctor_name, status) VALUES ('rx1','u_patient_demo','Tab. Paracetamol','500 mg','Every 8 hours','5 days',?, 'Prof. Dr. Muhammad Zarin','Active')", [d(-12)], c);
    await q("INSERT INTO tests (id, patient_id, name, test_date, status, result) VALUES ('t1','u_patient_demo','Abdominal Ultrasound',?, 'Completed','Gallstones noted; no ductal dilatation.')", [d(-14)], c);
  });
  return true;
}
