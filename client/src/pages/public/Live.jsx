import { Link } from "react-router-dom";
import { Radio } from "lucide-react";
import PulseDivider from "../../../components/PulseDivider";
import SessionCard from "../../components/SessionCard";
import { Alert, btn, useFetch } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";

const Block = ({ title, list, empty }) => (
  <section className="mt-12">
    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h2>
    {list.length === 0 ? <p className="theme-muted mt-3 rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm dark:border-slate-700">{empty}</p> : <div className="mt-4 grid gap-4 md:grid-cols-2">{list.map((s) => <SessionCard key={s.id} s={s} />)}</div>}
  </section>
);

// Public sessions only. Trainee-only and invitation-only sessions never appear here.
export default function Live() {
  const { user } = useAuth();
  const { data, loading, error } = useFetch("/sessions/public");
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-32 sm:px-6 lg:px-8">
      <div className="text-center"><PulseDivider label="Live Sessions" /><h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">Live sessions and education</h1><p className="theme-muted mx-auto mt-4 max-w-xl">Public awareness sessions, patient education and conferences hosted by Prof. Dr. Muhammad Zarin.</p></div>
      {loading ? <div className="mt-12 h-48 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-800/60" /> : error ? <div className="mt-10"><Alert>Sessions could not be loaded: {error}</Alert></div> : (
        <>
          {data.live.length > 0 && <Block title="Live now" list={data.live} />}
          <Block title="Upcoming sessions" list={data.upcoming} empty="No public sessions are scheduled right now. Check back soon." />
          <Block title="Past sessions" list={data.past} empty="No past public sessions yet." />
        </>
      )}
      {!user && <div className="mt-14 flex flex-col items-center gap-3 rounded-2xl border border-slate-200 p-8 text-center dark:border-slate-800"><Radio className="text-purple-600 dark:text-purple-300" /><p className="font-medium">Training classes and trainee-only recordings</p><p className="theme-muted max-w-md text-sm">Trainee sessions are available to approved trainee accounts.</p><div className="flex gap-2"><Link to="/trainee-login" className={btn("primary")}>Trainee login</Link><Link to="/trainee-register" className={btn("outline")}>Request an account</Link></div></div>}
    </div>
  );
}
