import { useState } from "react";
import ProfilePhoto from "../../components/photo/ProfilePhoto";
import { Alert, Button, Card, Field, PageHeader, inputCls } from "../../components/ui";
import PasswordInput from "../../components/PasswordInput";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { firebaseConfigured, updateFirebasePassword } from "../../lib/firebase";

export default function Profile() {
  const { user, setUser } = useAuth();
  const [f, setF] = useState({ name: user.name, institution: user.profile.institution || "", trainingLevel: user.profile.trainingLevel || "" });
  const [pw, setPw] = useState({ current: "", next: "" }); const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const save = async () => { setErr(""); setMsg(""); setBusy(true); try { setUser(await api("/patient/profile", { method: "PUT", body: { name: f.name, profile: { institution: f.institution, trainingLevel: f.trainingLevel } } })); setMsg("Profile saved."); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const changePw = async () => { setErr(""); setMsg(""); try { if (firebaseConfigured) await updateFirebasePassword(pw.next); else await api("/me/password", { method: "POST", body: pw }); setPw({ current: "", next: "" }); setMsg("Password changed."); } catch (e) { setErr(e.message); } };
  return (
    <>
      <PageHeader title="My profile" subtitle="Your details and account security." />
      <div className="max-w-2xl"><ProfilePhoto /></div>
      <div className="max-w-2xl space-y-4">
        <Card>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls()} /></Field>
            <Field label="Email"><input value={user.email} disabled className={`${inputCls()} opacity-60`} /></Field>
            <Field label="Institution"><input value={f.institution} onChange={(e) => setF({ ...f, institution: e.target.value })} className={inputCls()} /></Field>
            <Field label="Training level"><input value={f.trainingLevel} onChange={(e) => setF({ ...f, trainingLevel: e.target.value })} className={inputCls()} /></Field>
          </div>
          <div className="mt-4"><Button onClick={save} loading={busy}>Save profile</Button></div>
        </Card>
        <Card><h2 className="mb-3 font-semibold">Change password</h2><div className="grid gap-3 sm:max-w-sm">{!firebaseConfigured && <Field label="Current password"><PasswordInput value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>}<Field label="New password"><PasswordInput value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field><div><Button variant="outline" onClick={changePw}>Update password</Button></div></div></Card>
        <Alert tone="green">{msg}</Alert><Alert>{err}</Alert>
      </div>
    </>
  );
}
