import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { Alert, Card, Empty, PageHeader, Spinner, Stat, btn, useFetch } from "../../components/ui";
import SessionCard from "../../components/SessionCard";
import { useAuth } from "../../context/AuthContext";

const Section = ({ title, link, children }) => (
  <section className="mt-8"><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2>{link && <Link to={link} className="text-sm font-medium text-purple-700 hover:underline dark:text-purple-300">View all</Link>}</div>{children}</section>
);

export default function Overview() {
  const { user } = useAuth();
  const { data, loading, error } = useFetch("/trainee/overview");
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const grid = (list, empty) => list.length === 0 ? <Card><Empty>{empty}</Empty></Card> : <div className="grid gap-4 xl:grid-cols-2">{list.map((s) => <SessionCard key={s.id} s={s} />)}</div>;
  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle="Your classes, conferences and recordings." action={<Link to="/trainee/appointments" className={btn("outline")}><CalendarDays size={16} /> Book an appointment</Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Live now" value={data.live.length} tone={data.live.length ? "text-red-600 dark:text-red-400" : ""} /><Stat label="Upcoming sessions" value={data.counts.upcoming} />
        <Stat label="Recordings available" value={data.counts.recordings} /><Stat label="Upcoming appointments" value={data.counts.appointments} />
      </div>
      {data.live.length > 0 && <Section title="Live now">{grid(data.live)}</Section>}
      {data.invitations.length > 0 && <Section title="Your invitations" link="/trainee/sessions">{grid(data.invitations)}</Section>}
      <Section title="Upcoming sessions" link="/trainee/sessions">{grid(data.upcoming, "No upcoming sessions have been scheduled yet.")}</Section>
      <Section title="Recent recordings" link="/trainee/sessions">{grid(data.recordings, "No recordings have been published yet.")}</Section>
    </>
  );
}
