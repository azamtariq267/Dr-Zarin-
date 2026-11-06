import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, Map, MapPin, Phone } from "lucide-react";
import PulseDivider from "../../../components/PulseDivider";
import { btn } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const today = DAYS[(new Date().getDay() + 6) % 7];
const closed = (h) => !h || /closed/i.test(h);

// Public, read-only view. Centers are managed by the doctor under Doctor Portal > Centers.
export default function Availability() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", items: [] });
  const [selectedId, setSelectedId] = useState("");
  useEffect(() => {
    api("/centers").then((items) => { setState({ loading: false, error: "", items }); setSelectedId(items[0]?.id || ""); })
      .catch((e) => setState({ loading: false, error: e.message, items: [] }));
  }, []);
  const center = state.items.find((c) => c.id === selectedId) || state.items[0];
  const bookTo = user ? (user.role === "patient" ? "/patient/appointments" : "/doctor/appointments") : "/login";

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-32 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <PulseDivider label="Centers & Availability" />
        <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">Where and when Dr. Zarin consults</h1>
        <p className="theme-muted mt-4">Choose a center to see its timings, location and contact details.</p>
      </div>

      {state.loading ? <div className="mt-12 h-72 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-800/60" />
        : state.error ? <p role="alert" className="mt-12 rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">Centers could not be loaded: {state.error}</p>
        : !center ? <p className="theme-muted mt-12 rounded-2xl border border-dashed border-slate-300 p-12 text-center dark:border-slate-700">No centers are currently available.</p>
        : (
          <>
            <div role="tablist" aria-label="Centers" className="mt-10 flex flex-wrap justify-center gap-2">
              {state.items.map((c) => <button key={c.id} role="tab" aria-selected={c.id === center.id} onClick={() => setSelectedId(c.id)} className={`rounded-full px-5 py-2.5 text-sm font-medium transition ${c.id === center.id ? "bg-purple-600 text-white" : "border border-slate-300 text-slate-700 hover:border-purple-400 dark:border-slate-700 dark:text-slate-200"}`}>{c.name}</button>)}
            </div>
            <div className="mt-8 grid gap-8 lg:grid-cols-5">
              <div className="min-w-0 space-y-8 lg:col-span-3">
                <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70" aria-labelledby="c-name">
                  <div className="flex flex-col gap-4 border-b border-slate-200 p-6 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                    <div><h2 id="c-name" className="text-xl font-semibold">{center.name}</h2><p className="theme-muted mt-1 flex gap-2 text-sm"><MapPin size={16} className="mt-0.5 shrink-0" />{center.address}</p></div>
                    {center.phone && <a href={`tel:${center.phone}`} className={btn("outline")}><Phone size={15} /> {center.phone}</a>}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-sm">
                      <caption className="sr-only">Weekly schedule for {center.name}</caption>
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400"><tr><th scope="col" className="px-5 py-3 font-medium">Day</th><th scope="col" className="px-5 py-3 font-medium">Hours</th><th scope="col" className="px-5 py-3 font-medium">Service</th></tr></thead>
                      <tbody>{center.schedule.map((r) => (
                        <tr key={r.day} className={`border-t border-slate-100 dark:border-slate-800 ${r.day === today ? "bg-purple-50/70 dark:bg-purple-500/10" : ""}`}>
                          <th scope="row" className="px-5 py-3.5 text-left font-semibold">{r.day}{r.day === today && <span className="ml-2 rounded-full bg-purple-600 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">Today</span>}</th>
                          <td className="px-5 py-3.5"><span className={closed(r.hours) ? "text-slate-400 dark:text-slate-500" : "text-slate-800 dark:text-slate-100"}>{r.hours}</span></td>
                          <td className="theme-muted px-5 py-3.5">{closed(r.hours) ? "—" : r.type}</td>
                        </tr>))}</tbody>
                    </table>
                  </div>
                </section>
                <section className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3 p-5"><Map size={18} className="text-purple-600 dark:text-purple-300" /><h3 className="font-semibold">Location</h3></div>
                  <iframe title={`${center.name} map`} className="h-[380px] w-full border-0" loading="lazy" src={`https://www.google.com/maps?q=${encodeURIComponent(center.mapQuery)}&output=embed`} />
                </section>
              </div>
              <aside className="min-w-0 lg:col-span-2">
                <div className="rounded-3xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-slate-900/70 lg:sticky lg:top-24">
                  <span className="grid size-12 place-items-center rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300"><CalendarCheck size={24} /></span>
                  <h2 className="mt-4 text-xl font-semibold">Need a consultation?</h2>
                  <p className="theme-muted mt-2 text-sm leading-6">{user ? "Choose a center, date and time from your patient portal." : "Appointments are booked from a patient account. Sign in or register to choose a center, date and time."}</p>
                  <div className="mt-6 grid gap-3">
                    <Link to={bookTo} className={btn("primary")}>{user ? "Go to appointments" : "Sign in to book"}</Link>
                    {!user && <Link to="/register" className={btn("outline")}>Create patient account</Link>}
                  </div>
                  <p className="theme-muted mt-5 text-xs">Hours marked “By Appointment” are arranged after booking.</p>
                </div>
              </aside>
            </div>
          </>
        )}
    </div>
  );
}
