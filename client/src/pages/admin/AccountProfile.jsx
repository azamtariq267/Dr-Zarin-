import { useState } from "react";
import { Alert, Button, Card, Field, PageHeader, inputCls } from "../../components/ui";
import PasswordInput from "../../components/PasswordInput";
import ProfilePhoto from "../../components/photo/ProfilePhoto";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { firebaseConfigured, updateFirebasePassword } from "../../lib/firebase";

// Simple account page (name, picture, password) for the administrator.
export default function AccountProfile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name); const [pw, setPw] = useState({ current: "", next: "" }); const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const save = async () => { setErr(""); setMsg(""); setBusy(true); try { setUser(await api("/patient/profile", { method: "PUT", body: { name } })); setMsg("Profile saved."); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const changePw = async () => { setErr(""); setMsg(""); try { if (firebaseConfigured) await updateFirebasePassword(pw.next); else await api("/me/password", { method: "POST", body: pw }); setPw({ current: "", next: "" }); setMsg("Password changed."); } catch (e) { setErr(e.message); } };
  return (
    <>
      <PageHeader title="My profile" subtitle="Your name, picture and password." />
      <div className="max-w-2xl"><ProfilePhoto />
        <div className="space-y-4">
          <Card><div className="grid gap-3 sm:grid-cols-2"><Field label="Full name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls()} /></Field><Field label="Email"><input value={user.email} disabled className={`${inputCls()} opacity-60`} /></Field></div><div className="mt-4"><Button onClick={save} loading={busy}>Save profile</Button></div></Card>
          <Card><h2 className="mb-3 font-semibold">Change password</h2><div className="grid gap-3 sm:max-w-sm">{!firebaseConfigured && <Field label="Current password"><PasswordInput value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>}<Field label="New password" hint="8+ characters with upper and lower case, a number and a symbol"><PasswordInput value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field><div><Button variant="outline" onClick={changePw}>Update password</Button></div></div></Card>
          <Alert tone="green">{msg}</Alert><Alert>{err}</Alert>
        </div>
      </div>
    </>
  );
}
