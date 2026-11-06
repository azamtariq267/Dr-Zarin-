import { useState } from "react";
import { CalendarX2, Plus, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Empty } from "../ui";
import ConfirmDialog from "../ConfirmDialog";
import TimeOffForm from "./TimeOffForm";
import { api } from "../../lib/api";
import { fmtRange, todayISO } from "../../lib/schedule";

export default function TimeOff({ availability, onChanged }) {
  const [adding, setAdding] = useState(false); const [del, setDel] = useState(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const today = todayISO();
  const upcoming = availability.exceptions.filter((e) => e.to >= today);
  const past = availability.exceptions.filter((e) => e.to < today).reverse();
  const name = (id) => availability.centers.find((c) => c.id === id)?.name || "One center";
  const remove = async () => { setBusy(true); try { await api(`/doctor/availability/exceptions/${del.id}`, { method: "DELETE" }); setDel(null); setMsg("Time off removed."); onChanged(); } finally { setBusy(false); } };
  const Row = ({ e, old }) => (
    <li className={`flex items-start justify-between gap-3 py-3 ${old ? "opacity-60" : ""}`}>
      <span className="min-w-0"><span className="flex flex-wrap items-center gap-2 font-medium">{fmtRange(e.from, e.to)}<Badge tone="red">{e.reason}</Badge></span><span className="theme-muted mt-1 block text-sm">{e.centerId ? name(e.centerId) : "All centers"}{e.note ? ` · ${e.note}` : ""}</span></span>
      {!old && <Button variant="ghost" aria-label={`Remove time off ${fmtRange(e.from, e.to)}`} onClick={() => setDel(e)}><Trash2 size={16} /></Button>}
    </li>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="theme-muted max-w-xl text-sm">Leave, surgery lists, conferences and holidays. Patients cannot book these dates.</p>{!adding && <Button onClick={() => { setMsg(""); setAdding(true); }}><Plus size={16} /> Add time off</Button>}</div>
      {adding && <Card><h2 className="mb-4 font-semibold">Add time off</h2><TimeOffForm initialScope="range" centers={availability.centers} onCancel={() => setAdding(false)} onSaved={(r) => { setAdding(false); setMsg(r.affectedAppointments ? `Saved. ${r.affectedAppointments} existing appointment${r.affectedAppointments > 1 ? "s fall" : " falls"} in this period. Review them under Appointments.` : "Time off added."); onChanged(); }} /></Card>}
      <Alert tone="green">{msg}</Alert>
      <Card className="!p-4">
        <h2 className="flex items-center gap-2 font-semibold"><CalendarX2 size={17} aria-hidden /> Upcoming</h2>
        {upcoming.length === 0 ? <Empty>No upcoming time off.</Empty> : <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">{upcoming.map((e) => <Row key={e.id} e={e} />)}</ul>}
      </Card>
      {past.length > 0 && <Card className="!p-4"><h2 className="font-semibold">Past</h2><ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">{past.slice(0, 10).map((e) => <Row key={e.id} e={e} old />)}</ul></Card>}
      <ConfirmDialog open={!!del} title="Remove this time off?" message={del ? `${del.reason}, ${fmtRange(del.from, del.to)}. Patients will be able to book these dates again.` : ""} confirmLabel="Remove" busy={busy} onConfirm={remove} onCancel={() => setDel(null)} />
    </div>
  );
}
