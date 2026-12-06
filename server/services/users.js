import { q, one } from "../db.js";
import { isoUtc, j } from "../util.js";
import { signFile } from "./files.js";

export const DEFAULT_SETTINGS = { autoConfirm: false, accounts: {}, traineeBooking: true, followUp: { enabled: true, days: 30, max: 1 } };
export const settingsOf = (profile) => ({ ...DEFAULT_SETTINGS, ...(profile?.settings || {}), followUp: { ...DEFAULT_SETTINGS.followUp, ...(profile?.settings?.followUp || {}) } });

export async function buildUser(row) {
  if (!row) return null;
  let profile = {};
  if (row.role === "patient") {
    const p = await one("SELECT * FROM patient_profiles WHERE user_id = ?", [row.id]) || {};
    profile = { dob: p.dob || "", gender: p.gender || "", address: p.address || "", city: p.city || "", bloodGroup: p.blood_group || "", allergies: p.allergies || "", conditions: p.conditions || "", emergencyName: p.emergency_name || "", emergencyPhone: p.emergency_phone || "", notify: j(p.notify, undefined) };
  } else if (row.role === "doctor" || row.role === "admin") {
    const p = await one("SELECT * FROM doctor_profiles WHERE user_id = ?", [row.id]) || {};
    profile = { fee: p.fee ?? 3000, education: p.education || "", experience: p.experience || "", workplace: p.workplace || "", location: p.location || "", bio: p.bio || "", certificates: j(p.certificates, []), gallery: j(p.gallery, []), settings: settingsOf({ settings: j(p.settings, {}) }) };
  } else if (row.role === "trainee") {
    const p = await one("SELECT * FROM trainee_profiles WHERE user_id = ?", [row.id]) || {};
    profile = { institution: p.institution || "", trainingLevel: p.training_level || "", notes: p.notes || "" };
  }
  return { id: row.id, role: row.role, name: row.name, email: row.email, phone: row.phone, verified: !!row.verified, status: row.status, accountDisabled: !!row.disabled_at, firebaseUid: row.firebase_uid || null, pmdc: row.pmdc || undefined, specialization: row.specialization || undefined, hospital: row.hospital || undefined, photoUrl: row.photo_file_id ? signFile(row.photo_file_id, 24 * 3600) : null, createdAt: isoUtc(row.created_at), profile, _hash: row.password_hash, _kyc: j(row.kyc, null) };
}
// What the browser may see: no password hash, no KYC file names.
export const publicUser = (u) => { const { _hash, _kyc, firebaseUid: _firebaseUid, ...rest } = u; return rest; };
export const getUser = async (id) => buildUser(await one("SELECT * FROM users WHERE id = ? AND disabled_at IS NULL", [id]));
export const approvedDoctors = () => q("SELECT u.id, u.name, u.specialization, u.hospital, d.fee, d.workplace, d.settings FROM users u JOIN doctor_profiles d ON d.user_id = u.id WHERE u.role = 'doctor' AND u.status = 'approved' AND u.disabled_at IS NULL ORDER BY u.created_at");
export const getDoctor = async (id) => { const u = await getUser(id); return u && u.role === "doctor" && u.status === "approved" ? u : null; };
