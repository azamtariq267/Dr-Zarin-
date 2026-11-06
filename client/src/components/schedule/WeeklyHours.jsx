import { useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Card, Empty, Field, inputCls } from "../ui";
import { api } from "../../lib/api";
import { DAYS, SLOT_LENGTHS, slotCount } from "../../lib/schedule";

function Editor({ center, weekly, onSaved }) {
  const [days, setDays] = useState(weekly.days); const [mins, setMins] = useState(weekly.slotMins);
  const [err, setErr] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false);
  const up = (d, k, v) => { setOk(""); setDays({ ...days, [d]: { ...days[d], [k]: v } }); };
  const save = async () => {
    setErr(""); setOk(""); setBusy(true);
    try { await api(`/doctor/availability/weekly/${center.id}`, { method: "PUT", body: { days, slotMins: mins } }); setOk("Weekly hours saved. Patients see the new times immediately."); onSaved(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Card>
      {weekly.source === "center-hours" && <p className="mb-4 rounded-lg bg-cyan-50 p-3 text-sm text-cyan-900 dark:bg-cyan-500/10 dark:text-cyan-100">These hours come from the timings listed for this center. Save to set your own bookable hours.</p>}
      <div className="grid gap-4 sm:max-w-xs"><Field label="Appointment length"><select value={mins} onChange={(e) => { setMins(Number(e.target.value)); setOk(""); }} className={inputCls()}>{SLOT_LENGTHS.map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></Field></div>
      <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
        {DAYS.map((d) => {
          const x = days[d]; const n = slotCount(x, mins);
          return (
            <div key={d} className={`grid items-center gap-3 py-3 lg:grid-cols-[170px_1fr_110px] ${x.on ? "" : "opacity-70"}`}>
              <div className="flex items-center gap-3">
                <button type="button" role="switch" aria-checked={x.on} aria-label={`${d} available`} onClick={() => up(d, "on", !x.on)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${x.on ? "bg-purple-600" : "bg-slate-300 dark:bg-slate-600"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${x.on ? "left-[22px]" : "left-0.5"}`} /></button>
                <span><span className="block font-medium">{d}</span><span className="theme-muted block text-xs">{x.on ? "Available" : "Unavailable"}</span></span>
              </div>
              {x.on ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[["start", "Start"], ["end", "End"], ["breakStart", "Break from"], ["breakEnd", "Break to"]].map(([k, l]) => <label key={k} className="text-xs text-slate-500 dark:text-slate-400">{l}<input type="time" value={x[k]} onChange={(e) => up(d, k, e.target.value)} className={inputCls()} /></label>)}
                </div>
              ) : <p className="theme-muted text-sm">No appointments are offered on {d}s.</p>}
              <p className="theme-muted text-sm lg:text-right">{x.on ? `${n} slot${n === 1 ? "" : "s"}` : "—"}</p>
            </div>
          );
        })}
      </div>
      <div className="mt-4 space-y-3"><Alert>{err}</Alert><Alert tone="green">{ok}</Alert><Button onClick={save} loading={busy}>Save weekly hours</Button></div>
    </Card>
  );
}

export default function WeeklyHours({ availability, onChanged }) {
  const [centerId, setCenterId] = useState(availability.centers[0]?.id || "");
  const center = availability.centers.find((c) => c.id === centerId) || availability.centers[0];
  if (!center) return <Card><Empty>No active centers. <Link to="/doctor/centers" className="font-medium text-purple-700 underline dark:text-purple-300">Add a center</Link> first, then set its weekly hours here.</Empty></Card>;
  return (
    <div className="space-y-4">
      <div className="max-w-sm"><Field label="Center"><select value={center.id} onChange={(e) => setCenterId(e.target.value)} className={inputCls()}>{availability.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
      <Editor key={center.id} center={center} weekly={availability.weekly[center.id]} onSaved={onChanged} />
    </div>
  );
}
