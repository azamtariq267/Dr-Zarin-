import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import AuthShell, { TABS } from "../../components/AuthShell";
import PasswordInput from "../../components/PasswordInput";
import EmailVerificationStep from "../../components/EmailVerificationStep";
import { Alert, Field, btnPrimary, inputCls } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { createOrSignInFirebaseAccount, firebaseConfigured, sendFirebaseEmailVerification, signInFirebaseAccount, signInWithGoogle } from "../../lib/firebase";
import { firebaseErrorMessage } from "../../lib/firebase-errors";
import { hasStrongPassword, PASSWORD_ERROR } from "../../lib/validation";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+92|0092|0)?3\d{9}$/;

// Keyed by path so switching tabs never carries typed credentials over to another account type.
export default function Auth() { return <AuthForm key={useLocation().pathname} />; }

const ROLE_OF = { login: "patient", register: "patient", trainee: "trainee", doctor: "doctor", admin: "admin" };
const HOME = { patient: "/patient", trainee: "/trainee", doctor: "/doctor", admin: "/admin" };

function AuthForm() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const tab = TABS.find((t) => t.path === pathname)?.key || (pathname === "/admin-login" ? "admin" : "login");
  const [form, setForm] = useState({ name: "", phone: "", email: "", identifier: "", password: "", confirm: "", terms: false });
  const [errors, setErrors] = useState({});
  const [serverErr, setServerErr] = useState("");
  const [firebaseErrorCode, setFirebaseErrorCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const showPending = (role, message) => {
    if (role === "trainee") navigate("/trainee-pending");
    else if (role === "doctor") navigate("/doctor-pending");
    else setServerErr(message || "Your account is awaiting approval.");
  };

  const validate = () => {
    const e = {};
    if (tab === "register") {
      if (form.name.trim().length < 3) e.name = "Enter your full name";
      if (!PHONE_RE.test(form.phone.replace(/[\s-]/g, ""))) e.phone = "Enter a valid mobile number";
      if (!EMAIL_RE.test(form.email)) e.email = "Enter a valid email";
      if (!hasStrongPassword(form.password)) e.password = PASSWORD_ERROR;
      if (form.confirm !== form.password) e.confirm = "Passwords do not match";
      if (!form.terms) e.terms = "You must accept the terms to continue";
    } else {
      if (!EMAIL_RE.test(form.identifier.trim())) e.identifier = "Enter a valid email address";
      if (!form.password) e.password = "Enter your password";
    }
    return e;
  };

  const finish = (res, role) => {
    if (res.pending) { showPending(role, res.message); return; }
    if (!res?.token || !res.user || res.user.role !== role) throw new Error("The server returned an invalid sign-in response. Please try again.");
    signIn(res.token, res.user);
    navigate(HOME[role] || "/patient");
  };
  const goToRoleLogin = (role) => navigate({ patient: "/login", doctor: "/doctor-login", trainee: "/trainee-login", admin: "/admin-login" }[role] || "/login", { replace: true });

  const googleLogin = async () => {
    setServerErr("");
    setBusy(true);
    const role = ROLE_OF[tab];
    let account;
    try {
      account = await signInWithGoogle();
      const result = await api("/auth/firebase/login", {
        method: "POST",
        body: { firebaseIdToken: account.idToken, role },
      });
      finish(result, role);
    } catch (error) {
      if (error.data?.code === "UNVERIFIED") {
        setVerification({ email: account?.user.email || form.identifier, role });
      } else if (error.data?.code === "PENDING") {
        showPending(role, error.message);
      } else {
        setFirebaseErrorCode(error.code || "");
        setServerErr(firebaseErrorMessage(error, "google"));
      }
    } finally {
      setBusy(false);
    }
  };

  const submit = async (ev) => {
    ev.preventDefault(); setServerErr(""); setFirebaseErrorCode("");
    const e = validate(); setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (tab === "register") {
        if (!firebaseConfigured) throw new Error("Firebase Authentication is not configured. Contact the site administrator.");
        const account = await createOrSignInFirebaseAccount(form.email, form.password);
        if (!account.user.emailVerified) await sendFirebaseEmailVerification(account.user, "patient");
        await api("/auth/register/patient", {
          method: "POST",
          body: {
            name: form.name,
            phone: form.phone,
            email: form.email,
            firebaseIdToken: account.idToken,
          },
        });
        setVerification({ email: account.user.email || form.email, role: "patient" });
      } else {
        const role = ROLE_OF[tab];
        if (!firebaseConfigured) throw new Error("Firebase Authentication is not configured. Contact the site administrator.");
        const account = await signInFirebaseAccount(form.identifier, form.password);
        try {
          finish(await api("/auth/firebase/login", { method: "POST", body: { firebaseIdToken: account.idToken, role } }), role);
        } catch (error) {
          if (error.data?.code === "UNVERIFIED") {
            setVerification({ email: account.user.email || form.identifier, role });
            return;
          }
          throw error;
        }
      }
    } catch (err) {
      if (err.data?.code === "UNVERIFIED") setVerification({ email: form.identifier, role: ROLE_OF[tab] });
      else if (err.data?.code === "PENDING") showPending(ROLE_OF[tab], err.message);
      else {
        setFirebaseErrorCode(err.code || "");
        setServerErr(firebaseErrorMessage(err, "password"));
      }
    } finally { setBusy(false); }
  };

  if (verification) return <AuthShell><EmailVerificationStep {...verification} onVerified={() => goToRoleLogin(verification.role)} onBack={() => setVerification(null)} /></AuthShell>;

  const heading = { login: ["Welcome Back", "Sign in to your patient account"], register: ["Create Account", "Register as a new patient"], admin: ["Administrator Access", "Sign in to the admin portal"], trainee: ["Trainee Access", "Sign in to classes, sessions and recordings"], doctor: ["Doctor Access", "Sign in to the doctor dashboard"] }[tab];
  return (
    <AuthShell active={tab}>
      <h2 className="text-xl font-semibold sm:text-2xl">{heading[0]}</h2>
      <p className="theme-muted mt-1 text-sm">{heading[1]}</p>
      {tab === "doctor" && <div className="mt-4 flex items-start gap-2 rounded-lg border border-purple-200 bg-purple-50 p-3 text-xs text-purple-800 dark:border-purple-500/30 dark:bg-purple-500/10 dark:text-purple-200"><Lock size={14} className="mt-0.5 shrink-0" /> Restricted access — verified doctors only.</div>}
      {tab !== "register" && firebaseConfigured && (
        <button type="button" onClick={googleLogin} disabled={busy} className="mt-5 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
          {busy ? "Please wait…" : "Continue with Google"}
        </button>
      )}
      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        {tab === "register" ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full Name" required error={errors.name}><input value={form.name} onChange={set("name")} placeholder="Your full name" autoComplete="name" className={inputCls(errors.name)} /></Field>
              <Field label="Phone (WhatsApp)" required error={errors.phone}><input value={form.phone} onChange={set("phone")} placeholder="0300 1234567" inputMode="tel" autoComplete="tel" className={inputCls(errors.phone)} /></Field>
            </div>
            <Field label="Email" required error={errors.email}><input type="email" value={form.email} onChange={set("email")} placeholder="you@example.com" autoComplete="email" className={inputCls(errors.email)} /></Field>
            <Field label="Password" required error={errors.password}><PasswordInput value={form.password} onChange={set("password")} placeholder="Create a strong password" error={errors.password} autoComplete="new-password" /></Field>
            <Field label="Confirm Password" required error={errors.confirm}><PasswordInput value={form.confirm} onChange={set("confirm")} placeholder="Confirm your password" error={errors.confirm} autoComplete="new-password" /></Field>
            <div>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.terms} onChange={set("terms")} className="mt-0.5 size-4 accent-purple-600" /><span>I agree to the <span className="font-medium text-purple-600 dark:text-purple-400">Terms and Privacy Policy</span></span></label>
              {errors.terms && <p className="mt-1 text-xs text-red-500">{errors.terms}</p>}
            </div>
          </>
        ) : (
          <>
            <Field label="Email" error={errors.identifier}><input type="email" value={form.identifier} onChange={set("identifier")} placeholder={tab === "doctor" ? "doctor@example.com" : "you@example.com"} autoComplete="username" className={inputCls(errors.identifier)} /></Field>
            <Field label={<span className="flex justify-between"><span>Password</span></span>} error={errors.password}><PasswordInput value={form.password} onChange={set("password")} placeholder="Enter your password" error={errors.password} autoComplete="current-password" /></Field>
            <div className="text-right text-sm"><Link to="/forgot-password" className="font-medium text-purple-600 hover:underline dark:text-purple-400">Forgot password?</Link></div>
          </>
        )}
        <Alert>{serverErr}</Alert>
        {tab === "register" && firebaseErrorCode === "auth/invalid-credential" && (
          <p className="-mt-2 text-sm"><Link to="/forgot-password" className="font-medium text-purple-600 hover:underline dark:text-purple-400">Reset the password for this existing account</Link></p>
        )}
        <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Please wait…" : tab === "register" ? "Create Account" : tab === "doctor" ? "Login as Doctor" : tab === "trainee" ? "Login as Trainee" : tab === "admin" ? "Login as Admin" : "Login"}</button>
      </form>
      <p className="theme-muted mt-5 text-center text-sm">
        {tab === "login" && <>Don't have an account? <Link to="/register" className="font-medium text-purple-600 dark:text-purple-400">Create Account</Link></>}
        {tab === "register" && <>Already registered? <Link to="/login" className="font-medium text-purple-600 dark:text-purple-400">Login</Link></>}
        {tab === "trainee" && <>New trainee? <Link to="/trainee-register" className="font-medium text-purple-600 dark:text-purple-400">Request a trainee account</Link></>}
        {tab === "doctor" && <>New doctor? <Link to="/doctor-register" className="font-medium text-purple-600 dark:text-purple-400">Register with your PMDC number</Link></>}
      </p>
    </AuthShell>
  );
}
