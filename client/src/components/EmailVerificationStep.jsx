import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { getCurrentFirebaseUser, sendFirebaseEmailVerification } from "../lib/firebase";
import { Alert, btnPrimary } from "./ui";

export default function EmailVerificationStep({ email = "", role = "patient", onVerified, onBack, allowMissingUser = false }) {
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const checkStatus = useCallback(async () => {
    setErr("");
    setInfo("");
    setBusy(true);
    try {
      const { sdk, user } = await getCurrentFirebaseUser();
      if (!user) {
        if (!allowMissingUser) throw new Error("Your Firebase session has ended. Sign in again after verifying your email.");
        setVerified(true);
        setInfo("If you just clicked the Firebase verification link, continue to sign in. Otherwise, sign in and resend the verification email.");
        return;
      }
      await sdk.reload(user);
      if (!user.emailVerified) {
        setInfo("Your email is not verified yet. Open the link in your inbox, then check again.");
        return;
      }
      setVerified(true);
      setInfo("Your email is verified. Continue to sign in with your email and password.");
    } catch (error) {
      setErr(error.message || "Could not check your email verification. Please try again.");
    } finally {
      setBusy(false);
    }
  }, [allowMissingUser]);

  useEffect(() => {
    const timer = setTimeout(() => { void checkStatus(); }, 0);
    return () => clearTimeout(timer);
  }, [checkStatus]);

  const resend = async () => {
    setErr("");
    setInfo("");
    setBusy(true);
    try {
      const { sdk, user } = await getCurrentFirebaseUser();
      if (!user) throw new Error("Sign in with the email and password you registered with to resend the verification email.");
      await sdk.reload(user);
      if (user.emailVerified) {
        setInfo("Your email is already verified. Check your status to continue.");
        return;
      }
      await sendFirebaseEmailVerification(user, role);
      setInfo(`A new verification link was sent to ${user.email || email}.`);
      setWait(30);
    } catch (error) {
      setErr(error.message || "Could not resend the Firebase verification email.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid size-12 place-items-center rounded-full bg-purple-100 text-purple-600 dark:bg-purple-500/15"><MailCheck size={22} /></div>
      <div>
        <h2 className="text-xl font-semibold sm:text-2xl">Verify your email</h2>
        <p className="theme-muted mt-1 text-sm">
          Firebase sent a verification link to <b>{email || "your email address"}</b>. You must verify your email before you can access your account.
        </p>
      </div>
      <Alert>{err}</Alert>
      <Alert tone="green">{info}</Alert>
      <button type="button" onClick={checkStatus} disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? "Checking…" : "Check verification status"}
      </button>
        {verified ? (
          <button type="button" onClick={onVerified} className={`${btnPrimary} w-full`}>Continue to sign in</button>
        ) : (
          <button type="button" onClick={resend} disabled={busy || wait > 0} className="w-full text-sm font-medium text-purple-600 hover:underline disabled:text-slate-400 disabled:no-underline dark:text-purple-400">
            {wait > 0 ? `Resend verification email in ${wait}s` : "Resend verification email"}
          </button>
        )}
        <p className="theme-muted text-xs">If the message is missing, check Gmail Spam, Promotions, and All Mail. Add Firebase's sender to your contacts. Email providers decide whether a message reaches the inbox.</p>
      {onBack ? (
        <button type="button" onClick={onBack} className="w-full text-sm text-slate-500 hover:underline">Back to sign in</button>
      ) : (
        <p className="text-center text-sm"><Link to="/login" className="font-medium text-purple-600 hover:underline dark:text-purple-400">Back to login</Link></p>
      )}
    </div>
  );
}
