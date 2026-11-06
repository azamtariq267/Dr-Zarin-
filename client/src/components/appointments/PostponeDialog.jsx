import { useState } from "react";
import Modal from "../Modal";
import SlotPicker from "../SlotPicker";
import { Alert, Button, Field, fmtDate, inputCls } from "../ui";
import { api } from "../../lib/api";
import { todayISO } from "../../lib/schedule";

// Moves an appointment (and its Zoom meeting) to a new bookable date and time; the patient is notified.
export default function PostponeDialog({ appt, onClose, onSaved }) {
  const [date, setDate] = useState(""); const [time, setTime] = useState(""); const [override, setOverride] = useState(false);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (!appt) return null;
  const key = appt.mode === "online" ? "online" : appt.centerId || appt.center;
  const save = async () => {
    setErr(""); if (!date || !time) return setErr("Choose the new date and time.");
    setBusy(true);
    try { onSaved(await api(`/doctor/appointments/${appt.id}/postpone`, { method: "POST", body: { date, time, override } })); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Postpone appointment">
      <div className="space-y-4">
        <p className="text-sm"><b>{appt.patientName}</b> · {appt.id}<br /><span className="theme-muted">Currently {fmtDate(appt.date)} at {appt.time} ({appt.mode === "online" ? "Zoom" : appt.center})</span></p>
        <Field label="New date"><input type="date" min={todayISO()} value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} className={inputCls()} /></Field>
        {!override ? <div><p className="mb-2 text-sm font-medium">New time</p><SlotPicker doctorId={appt.doctorId} centerId={key} date={date} value={time} onChange={setTime} /></div>
          : <Field label="New time" hint="Any time, ignoring your availability"><select value={time} onChange={(e) => setTime(e.target.value)} className={inputCls()}><option value="">Select</option>{Array.from({ length: 48 }, (_, i) => { const h = Math.floor(i / 2), m = i % 2 ? "30" : "00"; return `${String(h % 12 || 12).padStart(2, "0")}:${m} ${h >= 12 ? "PM" : "AM"}`; }).map((t) => <option key={t}>{t}</option>)}</select></Field>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={override} onChange={(e) => { setOverride(e.target.checked); setTime(""); }} className="size-4 accent-purple-600" />Ignore my availability (use only for exceptions)</label>
        {appt.mode === "online" && <p className="theme-muted text-xs">The Zoom meeting time is updated automatically.</p>}
        <Alert>{err}</Alert>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Postpone and notify</Button></div>
      </div>
    </Modal>
  );
}
