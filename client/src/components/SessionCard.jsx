import { useEffect, useState } from "react";
import { CalendarClock, Clock, Lock, PlayCircle, Users, Video } from "lucide-react";
import { Badge, btn, fmtDate } from "./ui";

const TYPE = { conference: "Medical conference", lecture: "Trainee lecture", training: "Surgical training class", awareness: "Public awareness", "patient-education": "Patient education", consultation: "Consultation", other: "Session" };
const ACCESS = { public: ["Public", "green"], trainees: ["Registered trainees", "purple"], selected: ["Invited only", "blue"] };
const startMs = (s) => new Date(`${s.startAt.replace(" ", "T")}+05:00`).getTime(); // sessions are in Pakistan time

function useCountdown(s) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (s.status !== "scheduled") return; const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, [s.status]);
  if (s.status !== "scheduled") return "";
  const ms = startMs(s) - now; if (ms <= 0) return "Starting soon: waiting for the host to start";
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d > 0 ? `Starts in ${d}d ${h}h` : h > 0 ? `Starts in ${h}h ${m % 60}m` : `Starts in ${m} min`;
}

// Live status comes from the host (never from the clock). Join links appear only for people allowed to join.
export default function SessionCard({ s, children }) {
  const count = useCountdown(s);
  const [a, tone] = ACCESS[s.access] || ACCESS.public;
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center gap-2">
        {s.status === "live" ? <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white"><span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" />LIVE</span> : <Badge tone={s.status === "completed" ? "gray" : s.status === "cancelled" ? "red" : s.status === "draft" ? "amber" : "blue"}>{s.status === "scheduled" ? "Upcoming" : s.status}</Badge>}
        <Badge tone={tone}>{s.access === "selected" ? <span className="inline-flex items-center gap-1"><Lock size={11} aria-hidden />{a}</span> : a}</Badge>
        <span className="theme-muted text-xs">{TYPE[s.type] || "Session"}</span>
      </div>
      <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">{s.title}</h3>
      {s.description && <p className="theme-muted mt-1.5 line-clamp-3 text-sm leading-6">{s.description}</p>}
      <ul className="mt-3 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
        <li className="flex items-center gap-2"><CalendarClock size={15} aria-hidden />{fmtDate(s.date)} · {s.time} PKT · {s.durationMin} min</li>
        <li className="flex items-center gap-2"><Users size={15} aria-hidden />{s.presenter}</li>
        {count && <li className="flex items-center gap-2 font-medium text-purple-700 dark:text-purple-300"><Clock size={15} aria-hidden />{count}</li>}
      </ul>
      {s.summary && s.status === "completed" && <p className="theme-muted mt-3 text-sm">{s.summary}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {s.joinUrl && <a href={s.joinUrl} target="_blank" rel="noopener noreferrer" className={btn(s.status === "live" ? "primary" : "secondary")}><Video size={16} /> {s.status === "live" ? "Join now" : "Join link"}</a>}
        {s.status === "scheduled" && !s.joinUrl && s.hasMeeting === false && <span className="theme-muted text-xs">The meeting link will be added before the session.</span>}
        {s.status === "completed" && (s.recordingUrl ? <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer" className={btn("secondary")}><PlayCircle size={16} /> Watch recording</a> : <span className="theme-muted text-xs">{s.hasRecording ? "Recording is limited to eligible accounts. Sign in if you have access." : "No recording is available."}</span>)}
        {children}
      </div>
    </article>
  );
}
