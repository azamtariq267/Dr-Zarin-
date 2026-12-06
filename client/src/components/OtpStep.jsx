import { useEffect, useRef, useState } from "react";
import { MailCheck, MessageSquareText } from "lucide-react";
import { api } from "../lib/api";
import { firebaseConfigured, getFirebaseAuth } from "../lib/firebase";
import { Alert, btnPrimary, inputCls } from "./ui";

export default function OtpStep({ userId, phone, phoneProvider, sentTo, firebaseCredentials, onVerified, onBack }) {
  const [emailCode, setEmailCode] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [firebaseIdToken, setFirebaseIdToken] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(30);
  const verifier = useRef(null);
  const firebaseAuth = useRef(null);
  const firebaseSdk = useRef(null);
  const firebaseMode = phoneProvider === "firebase";

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => () => {
    verifier.current?.clear();
  }, []);

  const sendSms = async () => {
    setErr("");
    setInfo("");
    if (!firebaseConfigured || !phone) {
      setErr("Firebase phone verification is not configured in this client. Contact the site administrator.");
      return;
    }
    setBusy(true);
    try {
      firebaseSdk.current = await getFirebaseAuth();
      firebaseAuth.current = firebaseSdk.current.auth;
      verifier.current?.clear();
      verifier.current = new firebaseSdk.current.RecaptchaVerifier(firebaseAuth.current, "sms-recaptcha", { size: "invisible" });
      setConfirmation(await firebaseSdk.current.signInWithPhoneNumber(firebaseAuth.current, phone, verifier.current));
      setFirebaseIdToken("");
      setInfo(`An SMS code was sent to ${sentTo?.phone || "your phone"}.`);
    } catch (error) {
      verifier.current?.clear();
      verifier.current = null;
      setErr(error.message || "Could not send an SMS code. Check the phone number and try again.");
    } finally {
      setBusy(false);
    }
  };

  const resendEmail = async () => {
    setErr("");
    setInfo("");
    try {
      await api("/auth/otp/resend", { method: "POST", body: { userId } });
      setInfo("A new email verification code was sent.");
      setWait(30);
    } catch (error) {
      setErr(error.message);
    }
  };

  const verify = async (event) => {
    event.preventDefault();
    setErr("");
    setBusy(true);
    let activeFirebaseSignIn = false;
    const restoreFirebaseAccount = async () => {
      if (!activeFirebaseSignIn) return;
      activeFirebaseSignIn = false;
      try {
        await firebaseSdk.current.signOut(firebaseAuth.current);
        if (firebaseCredentials?.email && firebaseCredentials?.password) {
          await firebaseSdk.current.signInWithEmailAndPassword(firebaseAuth.current, firebaseCredentials.email, firebaseCredentials.password);
        }
      } catch (error) {
        setErr(error.message || "Verification completed, but your Firebase session could not be restored. Sign in again to continue.");
      }
    };
    try {
      let idToken = firebaseIdToken;
      if (firebaseMode && !idToken) {
        if (!confirmation) throw new Error("Send the SMS code first.");
        const result = await confirmation.confirm(smsCode);
        activeFirebaseSignIn = true;
        idToken = await result.user.getIdToken();
        setFirebaseIdToken(idToken);
      }
      const result = await api("/auth/otp/verify", {
        method: "POST",
        body: { userId, code: emailCode.trim(), ...(firebaseMode ? { firebaseIdToken: idToken } : {}) },
      });
      await restoreFirebaseAccount();
      onVerified(result);
    } catch (error) {
      setErr(error.message || "Verification failed. Check both codes and try again.");
    } finally {
      await restoreFirebaseAccount();
      setBusy(false);
    }
  };

  return (
    <form onSubmit={verify} className="space-y-4">
      <div className="grid size-12 place-items-center rounded-full bg-purple-100 text-purple-600 dark:bg-purple-500/15"><MailCheck size={22} /></div>
      <div>
        <h2 className="text-xl font-semibold sm:text-2xl">Verify your account</h2>
        <p className="theme-muted mt-1 text-sm">
          Enter the code sent to <b>{sentTo?.email}</b>. {firebaseMode
            ? <>We will also verify your phone number <b>{sentTo?.phone}</b> by Firebase SMS.</>
            : <>In local development, the same code is sent to <b>{sentTo?.phone}</b> on WhatsApp.</>}
        </p>
      </div>
      {firebaseMode && (
        <div className="space-y-3">
          <div id="sms-recaptcha" />
          {!confirmation ? (
            <button type="button" onClick={sendSms} disabled={busy} className={`${btnPrimary} w-full`}>
              <MessageSquareText size={17} /> Send SMS code
            </button>
          ) : (
            <div className="flex gap-2">
              <input value={smsCode} onChange={(event) => setSmsCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="SMS code" aria-label="SMS verification code" className={`${inputCls()} min-w-0 text-center tracking-[.25em]`} />
              <button type="button" onClick={sendSms} disabled={busy} className="shrink-0 rounded-lg border border-slate-200 px-3 text-sm font-medium dark:border-slate-700">Resend SMS</button>
            </div>
          )}
        </div>
      )}
      {!firebaseMode && <Alert tone="amber">Firebase is not configured. This local-development verification path is not suitable for production.</Alert>}
      <label className="block text-sm font-medium">
        Email verification code
        <input value={emailCode} onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" aria-label="Email verification code" className={`${inputCls()} mt-1.5 text-center text-2xl tracking-[.5em]`} autoFocus />
      </label>
      <Alert>{err}</Alert><Alert tone="green">{info}</Alert>
      <button className={`${btnPrimary} w-full`} disabled={emailCode.length !== 6 || (firebaseMode && (smsCode.length !== 6 || !confirmation)) || busy}>
        {busy ? "Verifying…" : "Verify account"}
      </button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onBack} className="text-slate-500 hover:underline">Back</button>
        <button type="button" onClick={resendEmail} disabled={wait > 0} className="font-medium text-purple-600 hover:underline disabled:text-slate-400 disabled:no-underline dark:text-purple-400">{wait > 0 ? `Resend email in ${wait}s` : "Resend email code"}</button>
      </div>
    </form>
  );
}
