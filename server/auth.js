import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import rateLimit from "express-rate-limit";
import { q, one, tx } from "./db.js";
import { ApiError, notify, sha, uid, isoUtc } from "./util.js";
import { sendEmail, sendWhatsApp } from "./notify.js";
import { firebasePhoneAuthEnabled, verifyFirebaseIdToken, verifyFirebasePhoneToken, setFirebasePassword } from "./services/firebase.js";
import { buildUser, getUser, publicUser } from "./services/users.js";

const SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";
const ADMIN_KEY = process.env.ADMIN_KEY || "change-me-admin-key";
const CLIENT_URL = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim(); // first origin is used for links in emails
export const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "data");
const KYC_DIR = path.join(DATA_DIR, "kyc");
fs.mkdirSync(KYC_DIR, { recursive: true });
if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || !process.env.ADMIN_KEY)) { console.error("JWT_SECRET and ADMIN_KEY must be set in production."); process.exit(1); }
if (!process.env.JWT_SECRET) console.warn("! JWT_SECRET not set - using an insecure dev secret.");
if (!process.env.ADMIN_KEY) console.warn("! ADMIN_KEY not set - default admin key is 'change-me-admin-key'.");

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PMDC_RE = /^\d{3,6}-[A-Z]$/;
export function normPhone(p = "") {
  let d = String(p).replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("0092")) d = d.slice(4); else if (d.startsWith("92")) d = d.slice(2); else if (d.startsWith("0")) d = d.slice(1);
  return /^3\d{9}$/.test(d) ? "+92" + d : null;
}
const sign = (u) => jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: "7d" });
const rolesOf = (r) => (r ? (Array.isArray(r) ? r : [r]) : null);

// requireAuth("doctor") or requireAuth(["patient","trainee"]). Authorization is always re-checked against the database.
export function requireAuth(role) {
  const allowed = rolesOf(role);
  return async (req, res, next) => {
    let p;
    try { p = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET); } catch { return res.status(401).json({ message: "Please sign in again." }); }
    const u = await getUser(p.id);
    if (!u || (allowed && !allowed.includes(u.role)) || (["doctor", "trainee", "admin"].includes(u.role) && u.status !== "approved")) return res.status(403).json({ message: "Not allowed." });
    req.user = u; next();
  };
}
const requireAdmin = (req, res, next) => (req.headers["x-admin-key"] === ADMIN_KEY ? next() : res.status(401).json({ message: "Invalid admin key." }));

function saveImage(dataUrl, label) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl || "");
  if (!m) throw new ApiError(400, `${label} must be a JPEG, PNG or WebP image.`);
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 4 * 1024 * 1024) throw new ApiError(400, `${label} is larger than 4 MB.`);
  const name = `${uid("kyc_")}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
  fs.writeFileSync(path.join(KYC_DIR, name), buf);
  return name;
}

async function issueOtp(user) {
  const code = String(crypto.randomInt(100000, 1000000));
  await q("INSERT INTO otps (user_id, hash, expires, attempts, sent_at) VALUES (?, ?, ?, 0, ?) ON DUPLICATE KEY UPDATE hash = VALUES(hash), expires = VALUES(expires), attempts = 0, sent_at = VALUES(sent_at)", [user.id, sha(code), Date.now() + 10 * 60000, Date.now()]);
  const msg = `Your ZarinCare verification code is ${code}. It expires in 10 minutes. Do not share it with anyone.`;
  const email = await sendEmail(user.email, "Your ZarinCare email verification code", msg);
  const whatsapp = firebasePhoneAuthEnabled() ? "firebase" : await sendWhatsApp(user.phone, msg);
  return { email, whatsapp };
}
const mask = (e) => e.replace(/^(.).*(@.*)$/, "$1***$2");
const sentTo = (u) => ({ email: mask(u.email), phone: u.phone.slice(0, 5) + "*****" + u.phone.slice(-2) });
export const PW_MSG = "Password needs 8+ characters with an uppercase letter, a lowercase letter, a number and a special character.";
const strongPw = (p) => !!p && p.length >= 8 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

async function validateBase(b, firebaseIdentity = null) {
  const name = String(b.name || "").trim(), email = String(b.email || "").trim().toLowerCase(), phone = normPhone(b.phone);
  if (name.length < 3) throw new ApiError(400, "Enter your full name.");
  if (!EMAIL_RE.test(email)) throw new ApiError(400, "Enter a valid email address.");
  if (!phone) throw new ApiError(400, "Enter a valid Pakistani mobile number (e.g. 0300 1234567).");
  if (!firebaseIdentity && !strongPw(b.password)) throw new ApiError(400, PW_MSG);
  if (await one("SELECT 1 FROM users WHERE email = ?", [email])) throw new ApiError(400, "This email is already registered.");
  if (await one("SELECT 1 FROM users WHERE phone = ?", [phone])) throw new ApiError(400, "This phone number is already registered.");
  return { name, email, phone, hash: firebaseIdentity ? null : bcrypt.hashSync(b.password, 10), firebaseUid: firebaseIdentity?.uid || null };
}
async function registrationFirebaseIdentity(body) {
  if (!firebasePhoneAuthEnabled()) return null;
  const claims = await verifyFirebaseIdToken(body?.firebaseIdToken);
  const email = String(body?.email || "").trim().toLowerCase();
  if (!claims.uid || claims.email?.toLowerCase() !== email || claims.firebase?.sign_in_provider !== "password") {
    throw new ApiError(400, "The Firebase account must use the registration email and password.");
  }
  return claims;
}
async function retryFirebaseRegistration(identity, role) {
  if (!identity) return null;
  const row = await one("SELECT id, role, verified FROM users WHERE firebase_uid = ?", [identity.uid]);
  if (!row) return null;
  if (row.role !== role || row.verified) throw new ApiError(409, "This Firebase account is already registered.");
  const user = await getUser(row.id);
  return {
    userId: user.id,
    phone: user.phone,
    phoneProvider: "firebase",
    sent: await issueOtp(user),
    sentTo: sentTo(user),
  };
}
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.RATE_LIMIT_MAX || 40), standardHeaders: true, legacyHeaders: false, message: { message: "Too many attempts. Please wait a few minutes and try again." } });

const r = Router();
r.use(["/auth/login", "/auth/otp", "/auth/forgot", "/auth/reset", "/auth/register", "/auth/firebase"], limiter);

r.post("/auth/register/patient", async (req, res) => {
  const identity = await registrationFirebaseIdentity(req.body);
  const retry = await retryFirebaseRegistration(identity, "patient");
  if (retry) return res.status(201).json(retry);
  const b = await validateBase(req.body || {}, identity); const id = uid("u_");
  await tx(async (c) => { await q("INSERT INTO users (id, role, name, email, phone, password_hash, firebase_uid, verified, status) VALUES (?, 'patient', ?, ?, ?, ?, ?, 0, 'approved')", [id, b.name, b.email, b.phone, b.hash, b.firebaseUid], c); await q("INSERT INTO patient_profiles (user_id) VALUES (?)", [id], c); });
  const u = await getUser(id); res.status(201).json({ userId: id, phone: u.phone, phoneProvider: firebasePhoneAuthEnabled() ? "firebase" : "development", sent: await issueOtp(u), sentTo: sentTo(u) });
});

// Trainees register openly but must be approved by the doctor before they can sign in.
r.post("/auth/register/trainee", async (req, res) => {
  const identity = await registrationFirebaseIdentity(req.body);
  const retry = await retryFirebaseRegistration(identity, "trainee");
  if (retry) return res.status(201).json(retry);
  const b = await validateBase(req.body || {}, identity); const id = uid("u_");
  const institution = String(req.body.institution || "").trim().slice(0, 190), level = String(req.body.trainingLevel || "").trim().slice(0, 80);
  if (institution.length < 2) throw new ApiError(400, "Enter your institution or hospital.");
  await tx(async (c) => { await q("INSERT INTO users (id, role, name, email, phone, password_hash, firebase_uid, verified, status) VALUES (?, 'trainee', ?, ?, ?, ?, ?, 0, 'pending')", [id, b.name, b.email, b.phone, b.hash, b.firebaseUid], c); await q("INSERT INTO trainee_profiles (user_id, institution, training_level) VALUES (?, ?, ?)", [id, institution, level], c); });
  const u = await getUser(id); res.status(201).json({ userId: id, phone: u.phone, phoneProvider: firebasePhoneAuthEnabled() ? "firebase" : "development", sent: await issueOtp(u), sentTo: sentTo(u) });
});

r.post("/auth/register/doctor", async (req, res) => {
  const files = [];
  let firebaseUid = null;
  try {
    const b = req.body || {};
    const identity = await registrationFirebaseIdentity(b);
    firebaseUid = identity?.uid || null;
    const retry = await retryFirebaseRegistration(identity, "doctor");
    if (retry) return res.status(201).json(retry);
    const pmdc = String(b.pmdc || "").trim().toUpperCase().replace(/\s/g, "");
    if (!PMDC_RE.test(pmdc)) throw new ApiError(400, "PMDC number is required, format like 12345-P.");
    if (await one("SELECT 1 FROM users WHERE pmdc = ?", [pmdc])) throw new ApiError(400, "This PMDC number is already registered.");
    if (!String(b.specialization || "").trim()) throw new ApiError(400, "Specialization is required.");
    const base = await validateBase(b, identity); const id = uid("u_");
    const kyc = { cnicFront: saveImage(b.cnicFront, "CNIC front"), cnicBack: saveImage(b.cnicBack, "CNIC back"), selfie: saveImage(b.selfie, "Live photo") };
    Object.values(kyc).forEach((f) => files.push(f));
    const hospital = String(b.hospital || "").trim();
    await tx(async (c) => {
      await q("INSERT INTO users (id, role, name, email, phone, password_hash, firebase_uid, verified, status, pmdc, specialization, hospital, kyc) VALUES (?, 'doctor', ?, ?, ?, ?, ?, 0, 'pending', ?, ?, ?, ?)", [id, base.name, base.email, base.phone, base.hash, base.firebaseUid, pmdc, String(b.specialization).trim(), hospital, JSON.stringify(kyc)], c);
      await q("INSERT INTO doctor_profiles (user_id, fee, workplace, settings) VALUES (?, 3000, ?, ?)", [id, hospital, "{}"], c);
    });
    const u = await getUser(id); res.status(201).json({ userId: id, phone: u.phone, phoneProvider: firebasePhoneAuthEnabled() ? "firebase" : "development", sent: await issueOtp(u), sentTo: sentTo(u) });
  } catch (e) {
    const committed = firebaseUid ? await one("SELECT 1 FROM users WHERE firebase_uid = ?", [firebaseUid]) : null;
    if (!committed) files.forEach((f) => fs.rmSync(path.join(KYC_DIR, f), { force: true }));
    throw e;
  }
});

r.post("/auth/otp/verify", async (req, res) => {
  const { userId, code } = req.body || {};
  const row = await one("SELECT * FROM otps WHERE user_id = ?", [userId]); const u = await getUser(userId);
  if (!u || !row) return res.status(400).json({ message: "No active code. Please request a new one." });
  if (Number(row.expires) < Date.now() || row.attempts >= 5) { await q("DELETE FROM otps WHERE user_id = ?", [userId]); return res.status(400).json({ message: "Code expired or too many attempts. Request a new one." }); }
  if (sha(code) !== row.hash) { await q("UPDATE otps SET attempts = attempts + 1 WHERE user_id = ?", [userId]); return res.status(400).json({ message: "Incorrect code." }); }
  if (firebasePhoneAuthEnabled()) {
    const verifiedPhone = await verifyFirebasePhoneToken(req.body?.firebaseIdToken);
    if (verifiedPhone !== u.phone) throw new ApiError(400, "The verified phone number does not match this account.");
  }
  await q("UPDATE users SET verified = 1 WHERE id = ?", [userId]); await q("DELETE FROM otps WHERE user_id = ?", [userId]);
  if (u.role === "doctor" && u.status !== "approved") return res.json({ pending: true, message: "Verified. Your account is awaiting PMDC approval." });
  if (u.role === "trainee" && u.status !== "approved") {
    for (const d of await q("SELECT id FROM users WHERE role = 'doctor' AND status = 'approved' AND disabled_at IS NULL")) await notify(d.id, `New trainee registration from ${u.name} is waiting for approval.`, "/doctor/trainees");
    return res.json({ pending: true, message: "Verified. Your trainee account is awaiting approval by the doctor." });
  }
  res.json({ token: sign(u), user: publicUser(await getUser(userId)) });
});

r.post("/auth/otp/resend", async (req, res) => {
  const u = await getUser(req.body?.userId); if (!u) return res.status(400).json({ message: "Unknown account." });
  const o = await one("SELECT sent_at FROM otps WHERE user_id = ?", [u.id]);
  if (o && Date.now() - Number(o.sent_at) < 30000) return res.status(429).json({ message: "Please wait 30 seconds before requesting another code." });
  res.json({ sent: await issueOtp(u), sentTo: sentTo(u), phoneProvider: firebasePhoneAuthEnabled() ? "firebase" : "development" });
});

r.post("/auth/login", async (req, res) => {
  const { identifier = "", password = "", role = "patient" } = req.body || {};
  if (!["patient", "trainee", "doctor", "admin"].includes(role)) return res.status(400).json({ message: "Unknown account type." });
  const id = String(identifier).trim().toLowerCase(), phone = normPhone(id);
  const row = await one("SELECT * FROM users WHERE role = ? AND (email = ? OR (? IS NOT NULL AND phone = ?))", [role, id, phone, phone]);
  if (row?.disabled_at) return res.status(401).json({ message: "Incorrect email/phone or password." });
  if (firebasePhoneAuthEnabled() && row?.firebase_uid) throw new ApiError(403, "Use your Firebase email and password to sign in.", { code: "FIREBASE_LOGIN_REQUIRED" });
  const u = await buildUser(row);
  if (!u || !u._hash || !bcrypt.compareSync(password, u._hash)) return res.status(401).json({ message: "Incorrect email/phone or password." });
  if (firebasePhoneAuthEnabled() && !u.firebaseUid) {
    const legacyLinkToken = jwt.sign({ id: u.id, purpose: "firebase-link" }, SECRET, { expiresIn: "5m" });
    if (!u.verified) {
      await issueOtp(u);
      return res.status(403).json({ code: "UNVERIFIED", userId: u.id, phone: u.phone, phoneProvider: "firebase", sentTo: sentTo(u), legacyLinkToken, legacyEmail: u.email, message: "Please verify your account. A new code was sent." });
    }
    if (["doctor", "trainee", "admin"].includes(role) && u.status !== "approved") {
      return res.status(403).json({ code: "PENDING", legacyLinkToken, legacyEmail: u.email, message: u.status === "rejected" ? "Your registration was rejected. Contact the administrator." : role === "doctor" ? "Your account is awaiting PMDC verification and approval." : "Your trainee account is awaiting approval by the doctor." });
    }
    return res.json({ legacyLinkToken, legacyEmail: u.email });
  }
  if (!u.verified) { await issueOtp(u); return res.status(403).json({ code: "UNVERIFIED", userId: u.id, phone: u.phone, phoneProvider: firebasePhoneAuthEnabled() ? "firebase" : "development", sentTo: sentTo(u), message: "Please verify your account. A new code was sent." }); }
  if (["doctor", "trainee", "admin"].includes(role) && u.status !== "approved") return res.status(403).json({ code: "PENDING", message: u.status === "rejected" ? "Your registration was rejected. Contact the administrator." : role === "doctor" ? "Your account is awaiting PMDC verification and approval." : "Your trainee account is awaiting approval by the doctor." });
  res.json({ token: sign(u), user: publicUser(u) });
});

r.post("/auth/firebase/login", async (req, res) => {
  const claims = await verifyFirebaseIdToken(req.body?.firebaseIdToken);
  if (claims.firebase?.sign_in_provider !== "password") throw new ApiError(401, "Sign in with your Firebase email and password.");
  const role = req.body?.role || "patient";
  if (!["patient", "trainee", "doctor", "admin"].includes(role)) throw new ApiError(400, "Unknown account type.");
  const row = await one("SELECT * FROM users WHERE firebase_uid = ? AND role = ?", [claims.uid, role]);
  if (!row) {
    const email = String(claims.email || "").toLowerCase();
    const legacyAccount = email ? await one("SELECT id FROM users WHERE email = ? AND role = ?", [email, role]) : null;
    if (legacyAccount) throw new ApiError(403, "This account needs a one-time migration. Sign in with your previous password first.", { code: "FIREBASE_NOT_LINKED" });
    throw new ApiError(401, "Incorrect email or password.");
  }
  if (row.disabled_at || String(claims.email || "").toLowerCase() !== row.email.toLowerCase()) {
    throw new ApiError(401, "Incorrect email or password.");
  }
  const u = await buildUser(row);
  if (!u.verified) {
    await issueOtp(u);
    throw new ApiError(403, "Please verify your account. A new code was sent.", { code: "UNVERIFIED", userId: u.id, phone: u.phone, phoneProvider: "firebase", sentTo: sentTo(u) });
  }
  if (["doctor", "trainee", "admin"].includes(role) && u.status !== "approved") {
    throw new ApiError(403, u.status === "rejected" ? "Your registration was rejected. Contact the administrator." : role === "doctor" ? "Your account is awaiting PMDC verification and approval." : "Your trainee account is awaiting approval by the doctor.", { code: "PENDING" });
  }
  res.json({ token: sign(u), user: publicUser(u) });
});

r.post("/auth/firebase/link", async (req, res) => {
  let migration;
  try { migration = jwt.verify(String(req.body?.legacyLinkToken || ""), SECRET); }
  catch { throw new ApiError(401, "Your one-time migration session expired. Sign in with your previous password again."); }
  if (migration.purpose !== "firebase-link" || typeof migration.id !== "string") {
    throw new ApiError(401, "Your one-time migration session is invalid.");
  }
  const claims = await verifyFirebaseIdToken(req.body?.firebaseIdToken);
  if (!claims.uid || claims.firebase?.sign_in_provider !== "password") {
    throw new ApiError(400, "Sign in with your Firebase email and password to continue.");
  }
  const row = await one("SELECT * FROM users WHERE id = ? AND disabled_at IS NULL", [migration.id]);
  if (!row || row.firebase_uid || !row.password_hash || String(claims.email || "").toLowerCase() !== row.email.toLowerCase()) {
    throw new ApiError(403, "This Firebase account cannot be linked to the requested account.");
  }
  const result = await q("UPDATE users SET firebase_uid = ?, password_hash = NULL WHERE id = ? AND firebase_uid IS NULL", [claims.uid, row.id]);
  if (!result.affectedRows) throw new ApiError(409, "This account was linked in another session. Sign in again.");
  const u = await getUser(row.id);
  if (!u) throw new ApiError(404, "Account not found.");
  if (!u.verified) {
    return res.json({ userId: u.id, phone: u.phone, phoneProvider: "firebase", sentTo: sentTo(u) });
  }
  if (["doctor", "trainee", "admin"].includes(u.role) && u.status !== "approved") {
    return res.json({ pending: true, role: u.role });
  }
  res.json({ token: sign(u), user: publicUser(u) });
});

r.post("/auth/forgot", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase(), phone = normPhone(req.body?.phone);
  const u = phone ? await getUser((await one("SELECT id FROM users WHERE email = ? AND phone = ?", [email, phone]))?.id) : null;
  if (u) {
    const token = crypto.randomBytes(32).toString("hex");
    await q("INSERT INTO resets (user_id, hash, expires) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE hash = VALUES(hash), expires = VALUES(expires)", [u.id, sha(token), Date.now() + 30 * 60000]);
    const link = `${CLIENT_URL}/reset-password?token=${token}`;
    await sendEmail(u.email, "Reset your ZarinCare password", `Use this link to set a new password (valid 30 minutes):\n${link}\n\nIf you did not request this, ignore this email.`, `<p>Use this link to set a new password (valid 30 minutes):</p><p><a href="${link}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`);
  }
  res.json({ message: "If the email and phone match an account, a reset link has been sent to that email." }); // same reply either way
});

r.post("/auth/reset", async (req, res) => {
  const { token = "", password = "" } = req.body || {};
  if (!strongPw(password)) return res.status(400).json({ message: PW_MSG });
  const t = await one("SELECT * FROM resets WHERE hash = ?", [sha(token)]);
  if (!t || Number(t.expires) < Date.now()) return res.status(400).json({ message: "This reset link is invalid or has expired." });
  const user = await one("SELECT firebase_uid FROM users WHERE id = ?", [t.user_id]);
  if (user?.firebase_uid) await setFirebasePassword(user.firebase_uid, password);
  else await q("UPDATE users SET password_hash = ? WHERE id = ?", [bcrypt.hashSync(password, 10), t.user_id]);
  await q("DELETE FROM resets WHERE user_id = ?", [t.user_id]);
  const linkedUser = user?.firebase_uid ? await getUser(t.user_id) : null;
  if (linkedUser) await sendEmail(linkedUser.email, "ZarinCare password changed", "Your account password was changed. If you did not make this change, contact the site administrator.");
  res.json({ message: "Password updated. You can sign in now." });
});

r.get("/me", requireAuth(), (req, res) => res.json(publicUser(req.user)));
r.post("/me/password", requireAuth(), async (req, res) => {
  const { current = "", next = "" } = req.body || {};
  if (!req.user._hash) throw new ApiError(400, "Change this password through Firebase.");
  if (!bcrypt.compareSync(current, req.user._hash)) return res.status(400).json({ message: "Current password is incorrect." });
  if (!strongPw(next)) return res.status(400).json({ message: PW_MSG });
  if (req.user.firebase_uid) {
    await setFirebasePassword(req.user.firebase_uid, next);
    await sendEmail(req.user.email, "ZarinCare password changed", "Your account password was changed. If you did not make this change, contact the site administrator.");
  } else {
    await q("UPDATE users SET password_hash = ? WHERE id = ?", [bcrypt.hashSync(next, 10), req.user.id]);
  }
  res.json({ ok: true });
});

// ---- Admin: manual PMDC approval (x-admin-key) ----
r.get("/admin/doctors", requireAdmin, async (req, res) => res.json(await Promise.all((await q("SELECT * FROM users WHERE role = 'doctor' AND disabled_at IS NULL")).map(async (row) => { const u = await buildUser(row); return { ...publicUser(u), kyc: u._kyc }; }))));
r.post("/admin/doctors/:id/:action", requireAdmin, async (req, res) => {
  const u = await getUser(req.params.id);
  if (!u || u.role !== "doctor" || !["approve", "reject"].includes(req.params.action)) return res.status(404).json({ message: "Not found." });
  const status = req.params.action === "approve" ? "approved" : "rejected";
  await q("UPDATE users SET status = ? WHERE id = ?", [status, u.id]);
  await sendEmail(u.email, `ZarinCare registration ${status}`, status === "approved" ? "Your PMDC verification is complete. You can now sign in to the doctor dashboard." : "Your registration could not be verified. Please contact the administrator.");
  res.json({ ok: true, status });
});
r.get("/admin/kyc/:file", requireAdmin, (req, res) => { const p = path.join(KYC_DIR, path.basename(req.params.file)); fs.existsSync(p) ? res.sendFile(p) : res.status(404).end(); });

export default r;
