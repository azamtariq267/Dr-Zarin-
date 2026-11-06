import { useState } from "react";
import { Ban, CalendarX2, Check, Clock, Minus, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Empty } from "../ui";
import ConfirmDialog from "../ConfirmDialog";
import TimeOffForm from "./TimeOffForm";
import { api } from "../../lib/api";
import { dayInfo, fmtLong, fmtRange, inCenter, todayISO } from "../../lib/schedule";

const ICON = { available: Check, unavailable: Ban, off: Minus };
const LABEL = { available: "Available", unavailable: "Unavailable", off: "Not a working day" };
const TONE = { available: "green", unavailable: "red", off: "gray" };

export default function DayDetail({ date, availability, appointments, filter, onChanged }) {
  const [form, setForm] = useState(false); const [del, setDel] = useState(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const info = dayInfo(date, availability, filter);
  const list = appointments.filter((a) => a.date === date && a.status !== "cancelled" && inCenter(a, filter, availability.centers)).sort((a, b) => a.time.localeCompare(b.time));
  const blockers = info.rows.filter((r) => r.exception).map((r) => r.exception).filter((e, i, arr) => arr.findIndex((x) => x.id === e.id) === i);
  const past = date < todayISO();
  const Icon = ICON[info.status];

  const saved = (r) => { setForm(false); setMsg(r.affectedAppointments ? `Saved. ${r.affectedAppointments} existing appointment${r.affectedAppointments > 1 ? "s fall" : " falls"} in this period. Review them under Appointments.` : "Marked as unavailable."); onChanged(); };
  const remove = async () => { setBusy(true); try { await api(`/doctor/availability/exceptions/${del.id}`, { method: "DELETE" }); setDel(null); setMsg("Time off removed."); onChanged(); } finally { setBusy(false); } };

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-semibold">{fmtLong(date)}</h2><p className="mt-1"><Badge tone={TONE[info.status]}><span className="inline-flex items-center gap-1"><Icon size={12} aria-hidden />{LABEL[info.status]}</span></Badge></p></div>
        {!past && !form && <Button variant="outline" onClick={() => { setMsg(""); setForm(true); }}><CalendarX2 size={16} /> Mark unavailable</Button>}
      </div>

      {form ? <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800"><TimeOffForm date={date} centers={availability.centers} onSaved={saved} onCancel={() => setForm(false)} /></div> : (
        <>
          <Alert tone="green">{msg}</Alert>
          <section className="mt-5" aria-label="Centers">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Centers</h3>
            {info.rows.length === 0 ? <Empty>No centers yet. Add one under Centers.</Empty> : (
              <ul className="space-y-2">{info.rows.map((r) => (
                <li key={r.center.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-3 text-sm dark:border-slate-800">
                  <span className="font-medium">{r.center.name}</span>
                  <span className="theme-muted text-right">
                    {r.state === "open" && <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden />{r.hours} · {r.slots} slots</span>}
                    {r.state === "off" && "Not scheduled"}
                    {r.state === "blocked" && <span className="font-medium text-red-700 dark:text-red-300">Unavailable: {r.exception.reason}</span>}
                  </span>
                </li>))}</ul>
            )}
          </section>
          {blockers.length > 0 && (
            <section className="mt-5" aria-label="Time off covering this date">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Time off</h3>
              <ul className="space-y-2">{blockers.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm dark:bg-red-500/10">
                  <span><b>{e.reason}</b>{e.note && <span className="theme-muted"> · {e.note}</span>}<span className="theme-muted block text-xs">{fmtRange(e.from, e.to)}{e.centerId ? ` · ${availability.centers.find((c) => c.id === e.centerId)?.name || "one center"}` : " · all centers"}</span></span>
                  {!past && <Button variant="ghost" aria-label={`Remove ${e.reason} time off`} onClick={() => setDel(e)}><Trash2 size={15} /></Button>}
                </li>))}</ul>
            </section>
          )}
          <section className="mt-5" aria-label="Appointments">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Appointments ({list.length})</h3>
            {list.length === 0 ? <p className="theme-muted text-sm">No appointments on this date.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">{list.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0"><span className="font-medium">{a.time} · {a.patientName}</span><span className="theme-muted block truncate text-xs">{a.type} · {a.center}</span></span>
                  <Badge>{a.status}</Badge>
                </li>))}</ul>
            )}
          </section>
        </>
      )}
      <ConfirmDialog open={!!del} title="Remove this time off?" message={del ? `${del.reason}, ${fmtRange(del.from, del.to)}. Patients will be able to book these dates again.` : ""} confirmLabel="Remove" busy={busy} onConfirm={remove} onCancel={() => setDel(null)} />
    </Card>
  );
}
