import { useState } from "react";
import { Link } from "react-router-dom";
import AuthShell from "../../components/AuthShell";
import { Alert, Field, btnPrimary, inputCls } from "../../components/ui";
import { firebaseConfigured, sendFirebasePasswordReset } from "../../lib/firebase";
import { firebaseErrorMessage } from "../../lib/firebase-errors";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr("Enter a valid email address.");
    setBusy(true);
    try {
      if (!firebaseConfigured) throw new Error("Firebase Authentication is not configured. Contact the site administrator.");
      try {
        await sendFirebasePasswordReset(email);
      } catch (firebaseError) {
        if (firebaseError.code !== "auth/user-not-found") throw firebaseError;
      }
      setMsg("If an account exists for that email, a password reset email has been sent.");
    } catch (e2) {
      setErr(firebaseErrorMessage(e2, "password-reset"));
    } finally { setBusy(false); }
  };
  return (
    <AuthShell>
      <h2 className="text-xl font-semibold sm:text-2xl">Forgot password?</h2>
      <p className="theme-muted mt-1 text-sm">Enter your account email. Firebase will send a secure password-reset link if an account exists.</p>
      {msg ? (
        <div className="mt-5 space-y-4"><Alert tone="green">{msg}</Alert><p className="theme-muted text-sm">Follow the instructions in the email. Check your spam folder if you don't see it.</p></div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-5 space-y-4">
          <Field label="Email" required><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className={inputCls()} /></Field>
          <Alert>{err}</Alert>
          <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-medium text-purple-600 dark:text-purple-400">Back to login</Link></p>
    </AuthShell>
  );
}
