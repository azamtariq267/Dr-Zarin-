import { useState } from "react";
import { Alert, Card, Field, PageHeader, btnPrimary, inputCls } from "../../components/ui";
import PasswordInput from "../../components/PasswordInput";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { firebaseConfigured, updateFirebasePassword } from "../../lib/firebase";

export default function Settings() {
  const { user, setUser } = useAuth();
  const [s, setS] = useState({ email: true, whatsapp: true, autoConfirm: false, accounts: {}, traineeBooking: true, ...user.profile.settings, followUp: { enabled: true, days: 30, max: 1, ...(user.profile.settings?.followUp || {}) } });
  const [pw, setPw] = useState({ current: "", next: "" }); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const acc = (k) => (e) => setS({ ...s, accounts: { ...s.accounts, [k]: e.target.value } });
  const save = async () => { setErr(""); try { setUser(await api("/doctor/profile", { method: "PUT", body: { profile: { settings: s } } })); setMsg("Settings saved."); } catch (e) { setErr(e.message); } };
  const changePw = async () => { setErr(""); setMsg(""); try { if (firebaseConfigured) await updateFirebasePassword(pw.next); else await api("/me/password", { method: "POST", body: pw }); setPw({ current: "", next: "" }); setMsg("Password changed."); } catch (e) { setErr(e.message); } };
  const tog = (k, l) => <label className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 text-sm last:border-0 dark:border-slate-800">{l}<input type="checkbox" checked={!!s[k]} onChange={(e) => setS({ ...s, [k]: e.target.checked })} className="size-4 accent-purple-600" /></label>;
  return (
    <>
      <PageHeader title="Settings" subtitle="Notifications, payments and security." />
      <div className="max-w-3xl space-y-4">
        <Card><h2 className="mb-2 font-semibold">Preferences</h2>{tog("email", "Email notifications")}{tog("whatsapp", "WhatsApp notifications")}{tog("autoConfirm", "Automatically confirm new appointments")}{tog("traineeBooking", "Allow trainees to book appointments")}</Card>
        <Card><h2 className="mb-1 font-semibold">Follow-up policy</h2><p className="theme-muted mb-3 text-sm">Eligible follow-ups have no consultation fee. Patients outside this policy pay the normal fee.</p>
          <label className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 text-sm dark:border-slate-800">Offer fee-free follow-ups<input type="checkbox" checked={!!s.followUp.enabled} onChange={(e) => setS({ ...s, followUp: { ...s.followUp, enabled: e.target.checked } })} className="size-4 accent-purple-600" /></label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Follow-up window (days after a completed consultation)"><input type="number" min={1} max={365} value={s.followUp.days} onChange={(e) => setS({ ...s, followUp: { ...s.followUp, days: e.target.value } })} className={inputCls()} /></Field><Field label="Free follow-ups per consultation"><input type="number" min={1} max={10} value={s.followUp.max} onChange={(e) => setS({ ...s, followUp: { ...s.followUp, max: e.target.value } })} className={inputCls()} /></Field></div></Card>
        <Card><h2 className="mb-1 font-semibold">Payment accounts</h2><p className="theme-muted mb-3 text-sm">Shown to patients when they pay an invoice.</p><div className="grid gap-3 sm:grid-cols-3">
          <Field label="JazzCash number"><input value={s.accounts.jazzcash || ""} onChange={acc("jazzcash")} className={inputCls()} /></Field><Field label="Easypaisa number"><input value={s.accounts.easypaisa || ""} onChange={acc("easypaisa")} className={inputCls()} /></Field><Field label="Bank (title / IBAN)"><input value={s.accounts.bank || ""} onChange={acc("bank")} className={inputCls()} /></Field></div></Card>
        <button onClick={save} className={btnPrimary}>Save settings</button>
        <Card><h2 className="mb-3 font-semibold">Change password</h2><div className="grid gap-3 sm:max-w-sm">{!firebaseConfigured && <Field label="Current password"><PasswordInput value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>}<Field label="New password"><PasswordInput value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field><button onClick={changePw} className={btnPrimary}>Change password</button></div></Card>
        <Alert tone="green">{msg}</Alert><Alert>{err}</Alert>
      </div>
    </>
  );
}
