import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Empty } from "./ui";

// Time-slot chooser fed by the real availability engine (hours, breaks, time off, taken slots).
export default function SlotPicker({ doctorId, centerId, date, value, onChange }) {
  const [state, setState] = useState({ loading: false, slots: [], blocked: false });
  useEffect(() => {
    if (!doctorId || !centerId || !date) { setState({ loading: false, slots: [], blocked: false }); return; }
    let live = true; setState((s) => ({ ...s, loading: true }));
    api(`/doctors/${doctorId}/slots?date=${date}&center=${encodeURIComponent(centerId)}`).then((r) => live && setState({ loading: false, slots: r.slots, blocked: !!r.unavailable })).catch(() => live && setState({ loading: false, slots: [], blocked: false }));
    return () => { live = false; };
  }, [doctorId, centerId, date]);
  if (!date) return <p className="theme-muted text-sm">Choose a date to see times.</p>;
  if (state.loading) return <p className="theme-muted text-sm">Loading times…</p>;
  if (!state.slots.length) return <Empty>{state.blocked ? "Not available on this date (time off)." : "No times are offered on this date."}</Empty>;
  return (
    <div role="radiogroup" aria-label="Time slots" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {state.slots.map((s) => <button key={s.time} type="button" role="radio" aria-checked={value === s.time} disabled={!s.available} onClick={() => onChange(s.time)} className={`rounded-lg border py-2 text-sm transition disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 ${value === s.time ? "border-purple-500 bg-purple-50 font-medium text-purple-700 dark:bg-purple-500/15 dark:text-purple-200" : "border-slate-200 hover:border-purple-300 dark:border-slate-700"}`}>{s.time}</button>)}
    </div>
  );
}
