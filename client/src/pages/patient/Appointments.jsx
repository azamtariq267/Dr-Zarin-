import { Fragment, useEffect, useState } from "react";
import { Check, MapPin, Video } from "lucide-react";
import { Alert, Badge, Card, Empty, PageHeader, Spinner, Table, Tabs, Td, btn, btnGhost, btnPrimary, fmtDate, inputCls, useFetch } from "../../components/ui";
import Avatar from "../../components/Avatar";
import MeetingBox from "../../components/MeetingBox";
import SlotPicker from "../../components/SlotPicker";
import { api } from "../../lib/api";
import { downloadIcs } from "../../lib/print";

const STEPS = ["Visit", "Date", "Time", "Details", "Confirm"];
const TYPES = ["Consultation", "Follow-up", "Pre-operative Assessment", "Post-operative Review"];
const UPCOMING = ["pending", "confirmed", "checked-in", "in-consultation"];

function ModeCard({ active, onClick, icon: Icon, title, text }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${active ? "border-purple-500 bg-purple-50 dark:bg-purple-500/10" : "border-slate-200 hover:border-purple-300 dark:border-slate-700"}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${active ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}><Icon size={20} /></span>
      <span><span className="block font-medium">{title}</span><span className="theme-muted block text-xs">{text}</span></span>
    </button>
  );
}

function Wizard({ onClose, onDone }) {
  const doctors = useFetch("/doctors"); const centers = useFetch("/centers");
  const [step, setStep] = useState(0); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [done, setDone] = useState(null);
  const [f, setF] = useState({ doctorId: "", mode: "in_person", center: "", centerId: "", date: "", time: "", type: TYPES[0], notes: "" });
  const [fu, setFu] = useState(null);
  const doctor = doctors.data?.find((d) => d.id === f.doctorId);
  const online = f.mode === "online"; const centerKey = online ? "online" : f.centerId;
  useEffect(() => { if (doctors.data?.length && !f.doctorId) setF((p) => ({ ...p, doctorId: doctors.data[0].id })); }, [doctors.data, f.doctorId]);
  useEffect(() => { if (f.type === "Follow-up" && f.doctorId) api(`/patient/follow-up?doctorId=${f.doctorId}`).then(setFu).catch(() => setFu(null)); }, [f.type, f.doctorId]);
  const today = new Date().toISOString().slice(0, 10);
  const freeFollowUp = f.type === "Follow-up" && fu?.eligible;

  const next = () => {
    setErr("");
    if (step === 0 && (!f.doctorId || !centerKey)) return setErr(online ? "Choose a doctor." : "Choose a doctor and a location.");
    if (step === 1 && (!f.date || f.date < today)) return setErr("Pick a date from today onwards.");
    if (step === 2 && !f.time) return setErr("Pick a time slot.");
    setStep(step + 1);
  };
  const confirm = async () => {
    setBusy(true); setErr("");
    try { const a = await api("/patient/appointments", { method: "POST", body: { doctorId: f.doctorId, mode: f.mode, centerId: f.centerId, date: f.date, time: f.time, type: f.type, notes: f.notes } }); setDone(a); onDone(); }
    catch (e) { setErr(e.message); if (e.status === 409) setStep(2); } finally { setBusy(false); }
  };

  if (done) return (
    <Card className="mx-auto mb-6 max-w-md text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><Check size={28} /></div>
      <h2 className="mt-3 text-xl font-semibold">Appointment requested</h2>
      <p className="theme-muted text-sm">{done.status === "confirmed" ? "Your appointment is confirmed." : "The doctor will confirm it shortly."}{done.mode === "online" ? " Your Zoom link appears under this appointment once it is confirmed." : ""}</p>
      <dl className="mt-4 space-y-2 rounded-lg bg-slate-50 p-4 text-left text-sm dark:bg-slate-800/50">
        {[["Appointment ID", done.id], ["Doctor", done.doctorName], ["Visit", done.mode === "online" ? "Online (Zoom)" : done.center], ["Date", fmtDate(done.date)], ["Time", done.time], ["Status", <Badge key="s">{done.status}</Badge>]].map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="theme-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
      </dl>
      {done.feeWaived && <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">No consultation fee: eligible follow-up.</p>}
      {done.followUp && !done.followUp.eligible && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-left text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{done.followUp.reason}</p>}
      {done.meetingError && <p className="mt-3 text-sm text-amber-700">{done.meetingError}</p>}
      <div className="mt-4 space-y-2"><button onClick={() => downloadIcs(done)} className={`${btnPrimary} w-full`}>Add to Calendar</button><button onClick={onClose} className={`${btnGhost} w-full`}>Return to Appointments</button></div>
    </Card>
  );

  return (
    <Card className="mb-6">
      <h2 className="font-semibold">Book New Appointment</h2>
      <ol className="my-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" aria-label="Progress">
        {STEPS.map((s, i) => <li key={s} className="flex items-center gap-1.5" aria-current={i === step ? "step" : undefined}><span className={`grid size-6 place-items-center rounded-full text-[11px] font-semibold ${i < step ? "bg-emerald-500 text-white" : i === step ? "bg-purple-600 text-white" : "bg-slate-200 text-slate-500 dark:bg-slate-700"}`}>{i < step ? <Check size={12} /> : i + 1}</span><span className={i === step ? "font-medium" : "theme-muted"}>{s}</span>{i < 4 && <span className="mx-1 h-px w-4 bg-slate-300 dark:bg-slate-600" />}</li>)}
      </ol>
      {step === 0 && (<div className="space-y-4">
        <div role="radiogroup" aria-label="Consultation type" className="grid gap-3 sm:grid-cols-2">
          <ModeCard active={!online} onClick={() => setF({ ...f, mode: "in_person", time: "" })} icon={MapPin} title="In-person visit" text="Meet the doctor at one of his centers." />
          <ModeCard active={online} onClick={() => setF({ ...f, mode: "online", center: "", centerId: "", time: "" })} icon={Video} title="Online video consultation" text="A Zoom meeting; the link is shared after confirmation." />
        </div>
        <label className="block text-sm font-medium">Doctor
          <select value={f.doctorId} onChange={(e) => setF({ ...f, doctorId: e.target.value })} className={`${inputCls()} mt-1.5`}>{doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.specialization}</option>)}</select></label>
        {!online && <><p className="text-sm font-medium">Select location</p>
          <div className="grid gap-3 sm:grid-cols-2">{centers.data?.map((c) => (
            <button key={c.id} type="button" onClick={() => setF({ ...f, center: c.name, centerId: c.id, time: "" })} aria-pressed={f.centerId === c.id} className={`rounded-lg border p-3 text-left text-sm transition ${f.centerId === c.id ? "border-purple-500 bg-purple-50 dark:bg-purple-500/10" : "border-slate-200 dark:border-slate-700"}`}><p className="font-medium">{c.name}</p><p className="theme-muted text-xs">{c.address}</p></button>))}</div></>}
      </div>)}
      {step === 1 && <label className="block text-sm font-medium">Select date<input type="date" min={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value, time: "" })} className={`${inputCls()} mt-1.5`} /></label>}
      {step === 2 && (<div><p className="mb-2 text-sm font-medium">Select a time ({online ? "Zoom consultation" : f.center})</p><SlotPicker doctorId={f.doctorId} centerId={centerKey} date={f.date} value={f.time} onChange={(t) => setF({ ...f, time: t })} /></div>)}
      {step === 3 && (<div className="space-y-3">
        <label className="block text-sm font-medium">Appointment type<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={`${inputCls()} mt-1.5`}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        {f.type === "Follow-up" && fu && (fu.eligible
          ? <Alert tone="green">No consultation fee: eligible follow-up. It will be linked to your visit on {fmtDate(fu.previous.date)} with {fu.previous.doctorName}.</Alert>
          : <Alert tone="amber">{fu.reason} The consultation fee of PKR {fu.fee.toLocaleString()} applies.</Alert>)}
        <label className="block text-sm font-medium">Reason / message<textarea rows={3} maxLength={500} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Briefly describe your concern" className={`${inputCls()} mt-1.5`} /></label></div>)}
      {step === 4 && <dl className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800/50">{[["Doctor", doctor?.name], ["Visit", online ? "Online video consultation (Zoom)" : f.center], ["Date", fmtDate(f.date)], ["Time", f.time], ["Type", f.type], ["Consultation fee", freeFollowUp ? "No consultation fee (eligible follow-up)" : `PKR ${(doctor?.fee || 0).toLocaleString()}`]].map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="theme-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>}
      <div className="mt-3"><Alert>{err}</Alert></div>
      <div className="mt-4 flex justify-between gap-2">
        <button onClick={step === 0 ? onClose : () => setStep(step - 1)} className={btnGhost}>{step === 0 ? "Cancel" : "Back"}</button>
        {step < 4 ? <button onClick={next} className={btnPrimary}>Next</button> : <button onClick={confirm} disabled={busy} className={btnPrimary}>{busy ? "Booking…" : "Confirm booking"}</button>}
      </div>
    </Card>
  );
}

export default function Appointments() {
  const { data, loading, reload } = useFetch("/patient/appointments");
  const [tab, setTab] = useState("upcoming"); const [book, setBook] = useState(false); const [view, setView] = useState(null); const [note, setNote] = useState("");
  const shown = data?.filter((a) => (tab === "upcoming" ? UPCOMING.includes(a.status) : tab === "cancelled" ? ["cancelled", "no-show"].includes(a.status) : a.status === tab)) || [];
  const cancel = async (a, rebook) => {
    if (!confirm(rebook ? "Cancel this appointment and choose a new time?" : "Cancel this appointment?")) return;
    const r = await api(`/patient/appointments/${a.id}/cancel`, { method: "POST" }); setNote(r.warning || ""); reload(); if (rebook) setBook(true);
  };
  return (
    <>
      <PageHeader title="My Appointments" subtitle="Book in-person or online (Zoom) appointments and manage them here." action={!book && <button onClick={() => setBook(true)} className={btnPrimary}>+ Book appointment</button>} />
      {book && <Wizard onClose={() => setBook(false)} onDone={reload} />}
      <Alert tone="amber">{note}</Alert>
      <Tabs tabs={[["upcoming", "Upcoming"], ["completed", "Completed"], ["cancelled", "Cancelled"]]} value={tab} onChange={setTab} />
      <Card className="!p-2">
        {loading ? <Spinner /> : shown.length === 0 ? <Empty>No {tab} appointments.</Empty> : (
          <Table head={["Appointment ID", "Doctor", "Date", "Time", "Type", "Status", "Actions"]}>
            {shown.map((a) => (<Fragment key={a.id}>
              <tr>
                <Td className="font-mono text-xs">{a.id}</Td>
                <Td><p className="flex items-center gap-2 font-medium"><Avatar src={a.doctorPhotoUrl} name={a.doctorName} size={28} />{a.doctorName}</p><p className="theme-muted flex items-center gap-1 text-xs">{a.mode === "online" ? <><Video size={12} aria-hidden /> Online (Zoom)</> : a.center}</p></Td>
                <Td>{fmtDate(a.date)}</Td><Td>{a.time}</Td>
                <Td>{a.type}{a.feeWaived && <span className="ml-1.5"><Badge tone="green">No fee</Badge></span>}</Td>
                <Td><Badge>{a.status}</Badge></Td>
                <Td><div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
                  {a.meeting?.joinUrl && <a href={a.meeting.joinUrl} target="_blank" rel="noopener noreferrer" className={`${btn("primary")} !px-2.5 !py-1 !text-xs`}><Video size={13} /> Join</a>}
                  <button onClick={() => setView(view === a.id ? null : a.id)} className="text-purple-600 dark:text-purple-300" aria-expanded={view === a.id}>View</button>
                  {["pending", "confirmed"].includes(a.status) && <><button onClick={() => cancel(a, true)} className="text-slate-600 dark:text-slate-300">Reschedule</button><button onClick={() => cancel(a)} className="text-red-600 dark:text-red-400">Cancel</button></>}</div></Td>
              </tr>
              {view === a.id && <tr><Td className="space-y-3 bg-slate-50 text-sm dark:bg-slate-800/40" colSpan={7}>
                <p>{a.mode === "online" ? "Online video consultation" : `Location: ${a.center}`} · Reason: {a.notes || "—"}{a.followUpOf ? ` · Follow-up to ${a.followUpOf}` : ""}</p>
                {a.mode === "online" && !a.meeting && <p className="theme-muted">The Zoom link will appear here once the doctor confirms this appointment.</p>}
                <MeetingBox meeting={a.meeting} title={`Online consultation with ${a.doctorName}`} when={`${fmtDate(a.date)} at ${a.time} (Pakistan time)`} />
              </Td></tr>}
            </Fragment>))}
          </Table>)}
      </Card>
    </>
  );
}
