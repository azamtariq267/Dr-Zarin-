import { useState } from "react";
import { Ban, Check, ChevronLeft, ChevronRight, Minus } from "lucide-react";
import { Button, Card, Tabs, inputCls } from "../ui";
import DayDetail from "./DayDetail";
import { DAYS, addDays, addMonths, dayInfo, fmtLong, fmtMonth, fmtRange, inCenter, monthGrid, todayISO, weekStart } from "../../lib/schedule";

const ICON = { available: Check, unavailable: Ban, off: Minus };
const CELL = {
  available: "border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
  unavailable: "border-red-200 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgba(239,68,68,.10)_6px_8px)] bg-red-50/70 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200",
  off: "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400",
};
const WORD = { available: "Available", unavailable: "Unavailable", off: "Off" };
const SHORT = { available: "Open", unavailable: "Time off", off: "Off" };

function Legend() {
  return <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300" aria-label="Legend">{["available", "unavailable", "off"].map((k) => { const I = ICON[k]; return <li key={k} className="inline-flex items-center gap-1.5"><span className={`grid size-5 place-items-center rounded border ${CELL[k]}`}><I size={11} aria-hidden /></span>{k === "off" ? "Not a working day" : WORD[k]}</li>; })}<li className="inline-flex items-center gap-1.5"><span className="grid size-5 place-items-center rounded-full bg-purple-600 text-[10px] font-semibold text-white">2</span>Appointments</li></ul>;
}

function Cell({ date, info, count, selected, today, dim, onPick }) {
  const I = ICON[info.status];
  return (
    <button type="button" onClick={() => onPick(date)} aria-pressed={selected} aria-label={`${fmtLong(date)}: ${WORD[info.status]}${count ? `, ${count} appointment${count > 1 ? "s" : ""}` : ""}`}
      className={`relative flex min-h-[3.75rem] flex-col items-start justify-between rounded-lg border p-1.5 text-left transition sm:min-h-[5.25rem] sm:p-2 ${CELL[info.status]} ${dim ? "opacity-45" : ""} ${selected ? "ring-2 ring-purple-600 ring-offset-1 dark:ring-purple-400 dark:ring-offset-gray-950" : "hover:brightness-95 dark:hover:brightness-125"}`}>
      <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${today ? "bg-purple-600 text-white" : ""}`}>{Number(date.slice(8))}</span>
      <span className="flex w-full items-end justify-between gap-1">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium"><I size={12} aria-hidden /><span className="hidden sm:inline">{SHORT[info.status]}</span></span>
      </span>
      {count > 0 && <span aria-hidden className="absolute bottom-1 right-1 grid min-w-5 sm:bottom-auto sm:right-1.5 sm:top-1.5 place-items-center rounded-full bg-purple-600 px-1 text-[10px] font-semibold leading-5 text-white">{count}</span>}
    </button>
  );
}

export default function Calendar({ availability, appointments, onChanged }) {
  const [view, setView] = useState("month"); const [cursor, setCursor] = useState(todayISO()); const [filter, setFilter] = useState("all");
  const today = todayISO();
  const count = (d) => appointments.filter((a) => a.date === d && a.status !== "cancelled" && inCenter(a, filter, availability.centers)).length;
  const step = (n) => setCursor(view === "month" ? addMonths(cursor, n) : addDays(cursor, n * (view === "week" ? 7 : 1)));
  const title = view === "month" ? fmtMonth(cursor) : view === "week" ? fmtRange(weekStart(cursor), addDays(weekStart(cursor), 6)) : fmtLong(cursor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart(cursor), i));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" aria-label="Previous" onClick={() => step(-1)} className="!px-2.5"><ChevronLeft size={18} /></Button>
          <Button variant="outline" aria-label="Next" onClick={() => step(1)} className="!px-2.5"><ChevronRight size={18} /></Button>
          <Button variant="outline" onClick={() => setCursor(today)}>Today</Button>
          <h2 className="ml-2 text-lg font-semibold" aria-live="polite">{title}</h2>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto">
          <label className="sr-only" htmlFor="cal-center">Center</label>
          <select id="cal-center" value={filter} onChange={(e) => setFilter(e.target.value)} className={`${inputCls()} min-w-0 max-w-full sm:!w-auto`}><option value="all">All centers</option>{availability.centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <div className="[&>div]:mb-0"><Tabs tabs={[["month", "Month"], ["week", "Week"], ["day", "Day"]]} value={view} onChange={setView} /></div>
        </div>
      </div>
      <Legend />

      <div className={view === "day" ? "" : "grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"}>
        {view === "month" && (
          <Card className="!p-3 sm:!p-4">
            <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:gap-2 dark:text-slate-400" aria-hidden>{DAYS.map((d) => <span key={d}>{d.slice(0, 3)}</span>)}</div>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {monthGrid(cursor).map((d) => <Cell key={d} date={d} info={dayInfo(d, availability, filter)} count={count(d)} selected={d === cursor} today={d === today} dim={d.slice(0, 7) !== cursor.slice(0, 7)} onPick={setCursor} />)}
            </div>
          </Card>
        )}
        {view === "week" && (
          <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
            {days.map((d) => {
              const info = dayInfo(d, availability, filter); const I = ICON[info.status]; const list = appointments.filter((a) => a.date === d && a.status !== "cancelled" && inCenter(a, filter, availability.centers));
              return (
                <li key={d}>
                  <button type="button" onClick={() => setCursor(d)} aria-pressed={d === cursor} className={`w-full rounded-xl border p-3 text-left transition ${CELL[info.status]} ${d === cursor ? "ring-2 ring-purple-600 dark:ring-purple-400" : ""}`}>
                    <span className="flex items-center justify-between gap-2"><span className="font-semibold">{fmtLong(d).replace(/ \d{4}$/, "")}{d === today && <span className="ml-2 rounded-full bg-purple-600 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">Today</span>}</span><span className="inline-flex items-center gap-1 text-xs font-medium"><I size={13} aria-hidden />{WORD[info.status]}</span></span>
                    <span className="mt-1.5 block text-xs opacity-90">{info.rows.filter((r) => r.state !== "off").map((r) => r.state === "open" ? `${r.center.name}: ${r.hours}` : `${r.center.name}: ${r.exception.reason}`).join(" · ") || "No consultation hours"}</span>
                    {list.length > 0 && <span className="mt-1.5 block text-xs font-medium">{list.length} appointment{list.length > 1 ? "s" : ""}: {list.slice(0, 3).map((a) => a.time).join(", ")}{list.length > 3 ? "…" : ""}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <DayDetail key={cursor} date={cursor} availability={availability} appointments={appointments} filter={filter} onChanged={onChanged} />
      </div>
    </div>
  );
}
