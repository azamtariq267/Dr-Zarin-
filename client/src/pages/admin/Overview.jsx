import { Link } from "react-router-dom";
import { Alert, Card, PageHeader, Spinner, Stat, btn, useFetch } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";

export default function Overview() {
  const { user } = useAuth();
  const { data, loading, error } = useFetch("/admin/overview");
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const { users, media, appointments, sessions } = data;
  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle="Website content, media and accounts at a glance." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Patients" value={users.patients} /><Stat label="Approved trainees" value={users.trainees} />
        <Stat label="Trainees awaiting approval" value={users.pendingTrainees} tone={users.pendingTrainees ? "text-amber-600 dark:text-amber-400" : ""} /><Stat label="Doctors" value={users.doctors} />
        <Stat label="Media items" value={media.total} /><Stat label="Published media" value={media.published} /><Stat label="On homepage slider" value={media.onSlider} /><Stat label="Live or upcoming sessions" value={sessions.live + sessions.upcoming} />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Card><h2 className="font-semibold">Website content</h2><p className="theme-muted mt-1 text-sm">Edit the homepage, About page, footer and branding.</p><Link to="/admin/website" className={`${btn("primary")} mt-4`}>Edit website</Link></Card>
        <Card><h2 className="font-semibold">Media library</h2><p className="theme-muted mt-1 text-sm">Upload photos and videos for the slider and gallery.</p><Link to="/admin/media" className={`${btn("primary")} mt-4`}>Open library</Link></Card>
        <Card><h2 className="font-semibold">Trainees</h2><p className="theme-muted mt-1 text-sm">{users.pendingTrainees ? `${users.pendingTrainees} account${users.pendingTrainees > 1 ? "s" : ""} waiting for approval.` : "Approve who can use the trainee portal."}</p><Link to="/admin/trainees" className={`${btn("primary")} mt-4`}>Review trainees</Link></Card>
      </div>
      <p className="theme-muted mt-6 text-xs">Appointments: {appointments.pending} pending, {appointments.confirmed} confirmed, {appointments.completed} completed. Clinical records are visible only to the treating doctor.</p>
    </>
  );
}
