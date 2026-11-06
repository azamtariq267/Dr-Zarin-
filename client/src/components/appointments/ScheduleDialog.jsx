import { useEffect, useState } from "react";
import Modal from "../Modal";
import SlotPicker from "../SlotPicker";
import { Alert, Button, Field, inputCls, useFetch } from "../ui";
import { api } from "../../lib/api";
import { todayISO } from "../../lib/schedule";

const TYPES = ["Consultation", "Follow-up", "Pre-operative Assessment", "Post-operative Review"];

// Doctor schedules an appointment (optionally with a Zoom meeting) for a registered patient or trainee.
export default function ScheduleDialog({ open, onClose, onSaved, doctorId }) {
  const centers = useFetch("/centers");
  const [q, setQ] = useState(""); const [people, setPeople] = useState([]); const [patient, setPatient] = useState(null);
  const [f, setF] = useState({ mode: "in_person", centerId: "", date: "", time: "", type: TYPES[0], notes: "", override: false });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (patient || q.trim().length < 2) { setPeople([]); return; } const t = setTimeout(() => api(`/doctor/people?q=${encodeURIComponent(q.trim())}`).then(setPeople).catch(() => setPeople([])), 250); return () => clearTimeout(t); }, [q, patient]);
  const online = f.mode === "online"; const key = online ? "online" : f.centerId;
  const save = async () => {
    setErr("");
    if (!patient) return setErr("Choose a patient.");
    if (!online && !f.centerId) return setErr("Choose a center.");
    if (!f.date || !f.time) return setErr("Choose a date and time.");
    setBusy(true);
    try { onSaved(await api("/doctor/appointments", { method: "POST", body: { patientId: patient.id, mode: f.mode, centerId: f.centerId, date: f.date, time: f.time, type: f.type, notes: f.notes, override: f.override } })); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Schedule an appointment" wide>
      <div className="space-y-4">
        <Field label="Patient or trainee" required>
          {patient ? <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-700"><span><b>{patient.name}</b> <span className="theme-muted">{patient.phone}</span></span><button type="button" onClick={() => { setPatient(null); setQ(""); }} className="text-xs font-medium text-purple-700 dark:text-purple-300">Change</button></div>
            : <div className="relative"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, phone or email" className={inputCls()} aria-label="Search patients" />
              {people.length > 0 && <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">{people.map((p) => <li key={p.id}><button type="button" onClick={() => setPatient(p)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><span>{p.name}</span><span className="theme-muted text-xs">{p.role} · {p.phone}</span></button></li>)}</ul>}</div>}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Visit"><select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value, centerId: "", time: "" })} className={inputCls()}><option value="in_person">In person</option><option value="online">Online (Zoom)</option></select></Field>
          {!online && <Field label="Center"><select value={f.centerId} onChange={(e) => setF({ ...f, centerId: e.target.value, time: "" })} className={inputCls()}><option value="">Select center</option>{centers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
          <Field label="Date"><input type="date" min={todayISO()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value, time: "" })} className={inputCls()} /></Field>
          <Field label="Type"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={inputCls()}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        </div>
        <div><p className="mb-2 text-sm font-medium">Time</p><SlotPicker doctorId={doctorId} centerId={key} date={f.date} value={f.time} onChange={(t) => setF({ ...f, time: t })} /></div>
        <Field label="Note (optional)"><input value={f.notes} maxLength={500} onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls()} /></Field>
        <p className="theme-muted text-xs">The appointment is confirmed immediately and the patient is notified.{online ? " A Zoom meeting is created automatically when Zoom is connected." : ""}</p>
        <Alert>{err}</Alert>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Schedule</Button></div>
      </div>
    </Modal>
  );
}
