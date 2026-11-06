import { useEffect, useState } from "react";
import Modal from "../Modal";
import { Alert, Button, inputCls, useFetch } from "../ui";
import { api } from "../../lib/api";

// Per-session access list: a checked trainee may join this session only; unchecking revokes access.
export default function ParticipantsDialog({ session, onClose, onSaved }) {
  const trainees = useFetch("/doctor/trainees");
  const [ids, setIds] = useState(null); const [q, setQ] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { api(`/doctor/sessions/${session.id}/participants`).then((p) => setIds(p.map((x) => x.id))).catch((e) => setErr(e.message)); }, [session.id]);
  const people = (trainees.data || []).filter((t) => t.status === "approved" && t.verified && `${t.name} ${t.institution} ${t.email}`.toLowerCase().includes(q.toLowerCase()));
  const save = async () => { setBusy(true); setErr(""); try { await api(`/doctor/sessions/${session.id}/participants`, { method: "PUT", body: { userIds: ids } }); onSaved(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`Participants: ${session.title}`}>
      <div className="space-y-3">
        {session.access !== "selected" && <Alert tone="amber">This session is not set to “Selected participants”, so this list is not used for access. Edit the session to change who can join.</Alert>}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search approved trainees" aria-label="Search trainees" className={inputCls()} />
        {ids === null ? <p className="theme-muted text-sm">Loading…</p> : (
          <ul className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">{people.length === 0 ? <li className="theme-muted p-3 text-sm">No approved trainees found.</li> : people.map((t) => <li key={t.id}><label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><input type="checkbox" checked={ids.includes(t.id)} onChange={() => setIds(ids.includes(t.id) ? ids.filter((x) => x !== t.id) : [...ids, t.id])} className="size-4 accent-purple-600" /><span>{t.name}<span className="theme-muted block text-xs">{t.institution} · {t.email}</span></span></label></li>)}</ul>
        )}
        <p className="theme-muted text-xs">{ids?.length || 0} selected. Newly added trainees are notified.</p>
        <Alert>{err}</Alert>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={ids === null}>Save participants</Button></div>
      </div>
    </Modal>
  );
}
