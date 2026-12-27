import { Router } from "express";
import jwt from "jsonwebtoken";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import rateLimit from "express-rate-limit";
import { q, one, tx } from "./db.js";
import { ApiError, notify, uid } from "./util.js";
import { sendEmail } from "./notify.js";
import { isSupportedFirebaseProvider, isVerifiedFirebaseIdentity, isVerifiedSocialFirebaseIdentity, verifyFirebaseIdToken } from "./services/firebase.js";
import { buildUser, getUser, publicUser } from "./services/users.js";

const SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";
const ADMIN_KEY = process.env.ADMIN_KEY || "change-me-admin-key";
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
    if (!u) return res.status(401).json({ message: "Please sign in again." });
    const firebaseIdToken = req.headers["x-firebase-id-token"];
    if (typeof firebaseIdToken !== "string" || !firebaseIdToken) return res.status(401).json({ message: "Firebase sign-in is required. Please sign in again." });
    const claims = await verifyFirebaseIdToken(firebaseIdToken);
    if (!isVerifiedFirebaseIdentity(claims, u)) return res.status(403).json({ message: "Verify your email and sign in again.", code: "EMAIL_UNVERIFIED" });
    if ((allowed && !allowed.includes(u.role)) || (["doctor", "trainee", "admin"].includes(u.role) && u.status !== "approved")) return res.status(403).json({ message: "Not allowed." });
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

async function validateBase(b, firebaseIdentity) {
  const name = String(b.name || "").trim(), email = String(b.email || "").trim().toLowerCase(), phone = normPhone(b.phone);
  if (name.length < 3) throw new ApiError(400, "Enter your full name.");
  if (!EMAIL_RE.test(email)) throw new ApiError(400, "Enter a valid email address.");
  if (!phone) throw new ApiError(400, "Enter a valid Pakistani mobile number (e.g. 0300 1234567).");
  if (!firebaseIdentity || firebaseIdentity.email?.toLowerCase() !== email) throw new ApiError(400, "The registration email must match the signed-in Firebase account.");
  return { name, email, phone, firebaseUid: firebaseIdentity.uid };
}
async function registrationFirebaseIdentity(body = {}) {
  const claims = await verifyFirebaseIdToken(body?.firebaseIdToken);
  const email = String(body?.email || "").trim().toLowerCase();
  const provider = claims.firebase?.sign_in_provider;
  if (!claims.uid || claims.email?.toLowerCase() !== email || !claims.email || !isSupportedFirebaseProvider(claims)
      || (provider !== "password" && !isVerifiedSocialFirebaseIdentity(claims))) {
    throw new ApiError(400, "Register with a matching Firebase Email/Password account or a verified Google or Facebook account.");
  }
  return claims;
}
async function existingRegistration(identity, role) {
  const byUid = await one("SELECT * FROM users WHERE firebase_uid = ?", [identity.uid]);
  const row = byUid || await one("SELECT * FROM users WHERE email = ?", [String(identity.email).toLowerCase()]);
  if (!row) return null;
  if (row.disabled_at || row.role !== role || row.email.toLowerCase() !== String(identity.email).toLowerCase()) {
    throw new ApiError(409, "This email is already associated with a different or disabled account.");
  }
  if (row.firebase_uid && row.firebase_uid !== identity.uid) throw new ApiError(409, "This account is linked to a different Firebase identity.");
  if (identity.email_verified !== true) return getUser(row.id);
  await q("UPDATE users SET firebase_uid = ?, password_hash = NULL, verified = ? WHERE id = ? AND (firebase_uid IS NULL OR firebase_uid = ?)", [
    identity.uid, 1, row.id, identity.uid,
  ]);
  return getUser(row.id);
}
async function prepareRegistration(body, role) {
  const identity = await registrationFirebaseIdentity(body);
  const base = await validateBase(body || {}, identity);
  const existing = await existingRegistration(identity, role);
  if (!existing && await one("SELECT 1 FROM users WHERE phone = ?", [base.phone])) {
    throw new ApiError(400, "This phone number is already registered.");
  }
  return { identity, base, existing };
}
const registrationResponse = (user, identity) => ({
  registered: true,
  email: user.email,
  role: user.role,
  emailVerified: identity.email_verified === true,
});
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.RATE_LIMIT_MAX || 40), standardHeaders: true, legacyHeaders: false, message: { message: "Too many attempts. Please wait a few minutes and try again." } });

const r = Router();
r.use(["/auth/register", "/auth/firebase"], limiter);

r.post("/auth/register/patient", async (req, res) => {
  const { identity, base, existing } = await prepareRegistration(req.body || {}, "patient");
  if (existing) return res.json(registrationResponse(existing, identity));
  const id = uid("u_");
  await tx(async (c) => {
    await q("INSERT INTO users (id, role, name, email, phone, password_hash, firebase_uid, verified, status) VALUES (?, 'patient', ?, ?, ?, NULL, ?, ?, 'approved')", [id, base.name, base.email, base.phone, base.firebaseUid, identity.email_verified === true ? 1 : 0], c);
    await q("INSERT INTO patient_profiles (user_id) VALUES (?)", [id], c);
  });
  res.status(201).json(registrationResponse(await getUser(id), identity));
});

r.post("/auth/register/trainee", async (req, res) => {
  const { identity, base, existing } = await prepareRegistration(req.body || {}, "trainee");
  if (existing) return res.json(registrationResponse(existing, identity));
  const institution = String(req.body.institution || "").trim().slice(0, 190), level = String(req.body.trainingLevel || "").trim().slice(0, 80);
  if (institution.length < 2) throw new ApiError(400, "Enter your institution or hospital.");
  const id = uid("u_");
  await tx(async (c) => {
    await q("INSERT INTO users (id, role, name, email, phone, password_hash, firebase_uid, verified, status) VALUES (?, 'trainee', ?, ?, ?, NULL, ?, ?, 'pending')", [id, base.name, base.email, base.phone, base.firebaseUid, identity.email_verified === true ? 1 : 0], c);
    await q("INSERT INTO trainee_profiles (user_id, institution, training_level) VALUES (?, ?, ?)", [id, institution, level], c);
  });
  res.status(201).json(registrationResponse(await getUser(id), identity));
});

r.post("/auth/register/doctor", async (req, res) => {
  const files = [];
  let firebaseUid = null;
  try {
    const b = req.body || {};
    const { identity, base, existing } = await prepareRegistration(b, "doctor");
    firebaseUid = identity?.uid || null;
    if (existing) return res.json(registrationResponse(existing, identity));
    const pmdc = String(b.pmdc || "").trim().toUpperCase().replace(/\s/g, "");
    if (!PMDC_RE.test(pmdc)) throw new ApiError(400, "PMDC number is required, format like 12345-P.");
    if (await one("SELECT 1 FROM users WHERE pmdc = ?", [pmdc])) throw new ApiError(400, "This PMDC number is already registered.");
    if (!String(b.specialization || "").trim()) throw new ApiError(400, "Specialization is required.");
    const kyc = { cnicFront: saveImage(b.cnicFront, "CNIC front"), cnicBack: saveImage(b.cnicBack, "CNIC back"), selfie: saveImage(b.selfie, "Live photo") };
    Object.values(kyc).forEach((f) => files.push(f));
    const hospital = String(b.hospital || "").trim();
    const id = uid("u_");
    await tx(async (c) => {
      await q("INSERT INTO users (id, role, name, email, phone, password_hash, firebase_uid, verified, status, pmdc, specialization, hospital, kyc) VALUES (?, 'doctor', ?, ?, ?, NULL, ?, ?, 'pending', ?, ?, ?, ?)", [id, base.name, base.email, base.phone, base.firebaseUid, identity.email_verified === true ? 1 : 0, pmdc, String(b.specialization).trim(), hospital, JSON.stringify(kyc)], c);
      await q("INSERT INTO doctor_profiles (user_id, fee, workplace, settings) VALUES (?, 3000, ?, ?)", [id, hospital, "{}"], c);
    });
    res.status(201).json(registrationResponse(await getUser(id), identity));
  } catch (e) {
    const committed = firebaseUid ? await one("SELECT 1 FROM users WHERE firebase_uid = ?", [firebaseUid]) : null;
    if (!committed) files.forEach((f) => fs.rmSync(path.join(KYC_DIR, f), { force: true }));
    throw e;
  }
});

r.post("/auth/firebase/login", async (req, res) => {
  const claims = await verifyFirebaseIdToken(req.body?.firebaseIdToken);
  if (!claims.uid || !isSupportedFirebaseProvider(claims)) throw new ApiError(401, "Sign in with Firebase Email/Password, Google, or Facebook.");
  const role = req.body?.role || "patient";
  if (!["patient", "trainee", "doctor", "admin"].includes(role)) throw new ApiError(400, "Unknown account type.");
  if (claims.email_verified !== true) {
    throw new ApiError(403, "Verify your email using the link sent by Firebase before signing in.", { code: "UNVERIFIED" });
  }
  const email = String(claims.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new ApiError(401, "The Firebase account does not have a verified email address.");
  let row = await one("SELECT * FROM users WHERE firebase_uid = ?", [claims.uid]);
  if (!row) row = await one("SELECT * FROM users WHERE email = ?", [email]);
  if (!row || row.disabled_at || row.email.toLowerCase() !== email) throw new ApiError(401, "No active ZarinCare account matches this Firebase identity.");
  if (row.role !== role) throw new ApiError(403, `This account is registered as ${row.role}. Sign in using the ${row.role} portal.`);
  if (row.firebase_uid && row.firebase_uid !== claims.uid) throw new ApiError(403, "This account is linked to a different Firebase identity.");
  const firstEmailVerification = !row.verified;
  if (!row.firebase_uid || !row.verified) {
    await q("UPDATE users SET firebase_uid = ?, password_hash = NULL, verified = 1 WHERE id = ? AND (firebase_uid IS NULL OR firebase_uid = ?)", [claims.uid, row.id, claims.uid]);
    row = await one("SELECT * FROM users WHERE id = ?", [row.id]);
  }
  if (firstEmailVerification && row.role === "trainee" && row.status !== "approved") {
    for (const doctor of await q("SELECT id FROM users WHERE role = 'doctor' AND status = 'approved' AND disabled_at IS NULL")) {
      await notify(doctor.id, `New trainee registration from ${row.name} is waiting for approval.`, "/doctor/trainees");
    }
  }
  if (["doctor", "trainee", "admin"].includes(role) && row.status !== "approved") {
    throw new ApiError(403, row.status === "rejected" ? "Your registration was rejected. Contact the administrator." : role === "doctor" ? "Your account is awaiting PMDC verification and approval." : role === "trainee" ? "Your trainee account is awaiting approval by the doctor." : "Your account is awaiting approval.", { code: "PENDING" });
  }
  const u = await buildUser(row);
  res.json({ token: sign(u), user: publicUser(u) });
});

r.get("/me", requireAuth(), (req, res) => res.json(publicUser(req.user)));

// ---- Admin: manual PMDC approval (x-admin-key) ----
r.get("/admin/doctors", requireAdmin, async (req, res) => res.json(await Promise.all((await q("SELECT * FROM users WHERE role = 'doctor' AND disabled_at IS NULL")).map(async (row) => { const u = await buildUser(row); return { ...publicUser(u), kyc: u._kyc }; }))));
r.post("/admin/doctors/:id/:action", requireAdmin, async (req, res) => {
  const u = await getUser(req.params.id);
  if (!u || u.role !== "doctor" || !["approve", "reject"].includes(req.params.action)) return res.status(404).json({ message: "Not found." });
  const status = req.params.action === "approve" ? "approved" : "rejected";
  await q("UPDATE users SET status = ? WHERE id = ?", [status, u.id]);
  let notificationSent = true;
  try {
    await sendEmail(u.email, `ZarinCare registration ${status}`, status === "approved" ? "Your PMDC verification is complete. You can now sign in to the doctor dashboard." : "Your registration could not be verified. Please contact the administrator.");
  } catch (error) {
    notificationSent = false;
    console.error("Doctor approval notification could not be sent:", error.message);
  }
  res.json({
    ok: true,
    status,
    notificationSent,
    ...(!notificationSent ? { message: "Account status updated, but the notification email could not be sent. Check SMTP configuration." } : {}),
  });
});
r.get("/admin/kyc/:file", requireAdmin, (req, res) => { const p = path.join(KYC_DIR, path.basename(req.params.file)); fs.existsSync(p) ? res.sendFile(p) : res.status(404).end(); });

export default r;
