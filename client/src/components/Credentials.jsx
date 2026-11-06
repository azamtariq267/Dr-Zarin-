import { GraduationCap } from "lucide-react";
import { useSite } from "../context/SiteContext";

export default function Credentials() {
  const { site } = useSite(); const CREDENTIALS = site.credentials, POSITIONS = site.positions;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <ul className="grid gap-3 sm:grid-cols-2">
        {CREDENTIALS.map((c) => (
          <li key={c.label} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300"><GraduationCap size={20} /></span>
            <span><span className="block font-semibold text-slate-900 dark:text-white">{c.label}</span><span className="theme-muted block text-sm">{c.note}</span></span>
          </li>
        ))}
      </ul>
      <ul className="space-y-3">
        {POSITIONS.map((p) => (
          <li key={p.role} className="rounded-xl border border-cyan-200 bg-cyan-50/60 p-4 dark:border-cyan-500/20 dark:bg-cyan-500/5">
            <p className="text-xs font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">{p.role}</p>
            <p className="mt-1 font-semibold text-slate-900 dark:text-white">{p.place}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
