import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import AuthShell from "../../components/AuthShell";
import PasswordInput from "../../components/PasswordInput";
import EmailVerificationStep from "../../components/EmailVerificationStep";
import { Alert, Field, btnPrimary, inputCls } from "../../components/ui";
import { api } from "../../lib/api";
import { createOrSignInFirebaseAccount, firebaseConfigured, sendFirebaseEmailVerification } from "../../lib/firebase";
import { firebaseErrorMessage } from "../../lib/firebase-errors";
import { hasStrongPassword, PASSWORD_ERROR } from "../../lib/validation";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+92|0092|0)?3\d{9}$/;
const LEVELS = ["Medical student", "House officer", "Postgraduate resident", "Surgical resident", "Fellow", "Other"];

// Trainees register openly, verify their email, then wait for the doctor's approval.
export default function TraineeRegister() {
  const navigate = useNavigate();
  const [f, setF] = useState({ name: "", phone: "", email: "", institution: "", trainingLevel: LEVELS[3], password: "", confirm: "" });
  const [errors, setErrors] = useState({}); const [serverErr, setServerErr] = useState(""); const [firebaseErrorCode, setFirebaseErrorCode] = useState(""); const [busy, setBusy] = useState(false); const [verification, setVerification] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (ev) => {
    ev.preventDefault(); setServerErr(""); setFirebaseErrorCode("");
    const e = {};
    if (f.name.trim().length < 3) e.name = "Enter your full name";
    if (!PHONE_RE.test(f.phone.replace(/[\s-]/g, ""))) e.phone = "Enter a valid mobile number";
    if (!EMAIL_RE.test(f.email)) e.email = "Enter a valid email";
    if (f.institution.trim().length < 2) e.institution = "Enter your institution or hospital";
    if (!hasStrongPassword(f.password)) e.password = PASSWORD_ERROR;
    if (f.confirm !== f.password) e.confirm = "Passwords do not match";
    setErrors(e); if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (!firebaseConfigured) throw new Error("Firebase Authentication is not configured. Contact the site administrator.");
      const account = await createOrSignInFirebaseAccount(f.email, f.password);
      if (!account.user.emailVerified) await sendFirebaseEmailVerification(account.user, "trainee");
      const { password: _password, confirm: _confirm, ...registration } = f;
      await api("/auth/register/trainee", { method: "POST", body: { ...registration, firebaseIdToken: account.idToken } });
      setVerification({ email: account.user.email || f.email, role: "trainee" });
    } catch (err) { setFirebaseErrorCode(err.code || ""); setServerErr(firebaseErrorMessage(err, "password")); } finally { setBusy(false); }
  };
  if (verification) return <AuthShell><EmailVerificationStep {...verification} onVerified={() => navigate("/trainee-login", { replace: true })} onBack={() => setVerification(null)} /></AuthShell>;
  return (
    <AuthShell wide>
      <h2 className="text-xl font-semibold sm:text-2xl">Request a trainee account</h2>
      <p className="theme-muted mt-1 text-sm">For doctors and students attending Prof. Zarin's classes and conferences. Verify your email; the doctor approves each account.</p>
      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={errors.name}><input value={f.name} onChange={set("name")} autoComplete="name" className={inputCls(errors.name)} /></Field>
          <Field label="Phone (WhatsApp)" required error={errors.phone}><input value={f.phone} onChange={set("phone")} inputMode="tel" placeholder="0300 1234567" autoComplete="tel" className={inputCls(errors.phone)} /></Field>
          <Field label="Email" required error={errors.email}><input type="email" value={f.email} onChange={set("email")} autoComplete="email" className={inputCls(errors.email)} /></Field>
          <Field label="Institution / hospital" required error={errors.institution}><input value={f.institution} onChange={set("institution")} className={inputCls(errors.institution)} /></Field>
        </div>
        <Field label="Training level"><select value={f.trainingLevel} onChange={set("trainingLevel")} className={inputCls()}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" required error={errors.password}><PasswordInput value={f.password} onChange={set("password")} error={errors.password} autoComplete="new-password" /></Field>
          <Field label="Confirm password" required error={errors.confirm}><PasswordInput value={f.confirm} onChange={set("confirm")} error={errors.confirm} autoComplete="new-password" /></Field>
        </div>
        <Alert>{serverErr}</Alert>
        {firebaseErrorCode === "auth/invalid-credential" && <p className="-mt-2 text-sm"><Link to="/forgot-password" className="font-medium text-purple-600 hover:underline dark:text-purple-400">Reset the password for this existing account</Link></p>}
        <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Please wait…" : "Request account"}</button>
      </form>
      <p className="theme-muted mt-5 text-center text-sm">Already approved? <Link to="/trainee-login" className="font-medium text-purple-600 dark:text-purple-400">Trainee login</Link></p>
    </AuthShell>
  );
}

export function TraineePending() {
  return (
    <AuthShell>
      <div className="space-y-4 text-center">
        <CheckCircle2 size={44} className="mx-auto text-emerald-500" />
        <h2 className="text-xl font-semibold">Request received</h2>
        <p className="theme-muted text-sm">Your email is verified. Sign in with your trainee email and password after the doctor approves your request.</p>
        <Link to="/" className={`${btnPrimary} w-full`}>Back to website</Link>
      </div>
    </AuthShell>
  );
}
