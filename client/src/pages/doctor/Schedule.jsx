import { useState } from "react";
import { Link } from "react-router-dom";
import { Alert, PageHeader, Spinner, Tabs, useFetch } from "../../components/ui";
import Calendar from "../../components/schedule/Calendar";
import WeeklyHours from "../../components/schedule/WeeklyHours";
import TimeOff from "../../components/schedule/TimeOff";

export default function Schedule() {
  const av = useFetch("/doctor/availability"); const appts = useFetch("/doctor/appointments");
  const [tab, setTab] = useState("calendar");
  // Spinner only on the first load; later reloads keep the screen (and its messages/selection) in place
  if ((av.loading && !av.data) || (appts.loading && !appts.data)) return <Spinner />;
  if (av.error || !av.data) return <Alert>{av.error || "Could not load your schedule."}</Alert>;
  return (
    <>
      <PageHeader title="Schedule" subtitle="Weekly hours per center, time off, and every appointment in one calendar." action={<Link to="/doctor/centers" className="text-sm font-medium text-purple-700 hover:underline dark:text-purple-300">Manage medical centers</Link>} />
      <Tabs tabs={[["calendar", "Calendar"], ["weekly", "Weekly hours"], ["timeoff", "Time off"]]} value={tab} onChange={setTab} />
      {tab === "calendar" && <Calendar availability={av.data} appointments={appts.data || []} onChanged={av.reload} />}
      {tab === "weekly" && <WeeklyHours availability={av.data} onChanged={av.reload} />}
      {tab === "timeoff" && <TimeOff availability={av.data} onChanged={av.reload} />}
    </>
  );
}
