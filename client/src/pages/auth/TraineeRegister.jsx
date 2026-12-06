import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import AuthShell from "../../components/AuthShell";
import PasswordInput from "../../components/PasswordInput";
import OtpStep from "../../components/OtpStep";
import { Alert, Field, btnPrimary, inputCls } from "../../components/ui";
import { api } from "../../lib/api";
import { createOrSignInFirebaseAccount, firebaseConfigured } from "../../lib/firebase";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+92|0092|0)?3\d{9}$/;
const LEVELS = ["Medical student", "House officer", "Postgraduate resident", "Surgical resident", "Fellow", "Other"];

// Trainees register openly, verify their contact details, then wait for the doctor's approval.
export default function TraineeRegister() {
  const navigate = useNavigate();
  const [f, setF] = useState({ name: "", phone: "", email: "", institution: "", trainingLevel: LEVELS[3], password: "", confirm: "" });
  const [errors, setErrors] = useState({}); const [serverErr, setServerErr] = useState(""); const [busy, setBusy] = useState(false); const [otp, setOtp] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (ev) => {
    ev.preventDefault(); setServerErr("");
    const e = {};
    if (f.name.trim().length < 3) e.name = "Enter your full name";
    if (!PHONE_RE.test(f.phone.replace(/[\s-]/g, ""))) e.phone = "Enter a valid mobile number";
    if (!EMAIL_RE.test(f.email)) e.email = "Enter a valid email";
    if (f.institution.trim().length < 2) e.institution = "Enter your institution or hospital";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = "8+ characters with letters and numbers";
    if (f.confirm !== f.password) e.confirm = "Passwords do not match";
    setErrors(e); if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const account = firebaseConfigured ? await createOrSignInFirebaseAccount(f.email, f.password) : null;
      const { password, confirm: _confirm, ...registration } = f;
      const r = await api("/auth/register/trainee", { method: "POST", body: { ...registration, ...(account ? { firebaseIdToken: account.idToken } : { password }) } });
      setOtp({ userId: r.userId, phone: r.phone, phoneProvider: r.phoneProvider, sentTo: r.sentTo, firebaseCredentials: account ? { email: f.email, password: f.password } : null });
    } catch (err) { setServerErr(err.message); } finally { setBusy(false); }
  };
  if (otp) return <AuthShell><OtpStep {...otp} onVerified={() => navigate("/trainee-pending")} onBack={() => setOtp(null)} /></AuthShell>;
  return (
    <AuthShell wide>
      <h2 className="text-xl font-semibold sm:text-2xl">Request a trainee account</h2>
      <p className="theme-muted mt-1 text-sm">For doctors and students attending Prof. Zarin's classes and conferences. The doctor approves each account.</p>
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
        <p className="theme-muted text-sm">Your contact details are verified. The doctor will review your trainee account; you can sign in once it is approved.</p>
        <Link to="/" className={`${btnPrimary} w-full`}>Back to website</Link>
      </div>
    </AuthShell>
  );
}
