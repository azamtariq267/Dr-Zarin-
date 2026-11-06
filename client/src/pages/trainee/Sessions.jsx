import { useState } from "react";
import { Alert, Card, Empty, PageHeader, Spinner, Tabs, useFetch } from "../../components/ui";
import SessionCard from "../../components/SessionCard";

export default function Sessions() {
  const { data, loading, error } = useFetch("/trainee/sessions");
  const [tab, setTab] = useState("upcoming");
  if (loading) return <Spinner />;
  if (error) return <Alert>{error}</Alert>;
  const lists = { upcoming: [...data.live, ...data.upcoming], invites: [...data.live, ...data.upcoming].filter((s) => s.invited), past: data.past };
  const list = lists[tab];
  const empty = { upcoming: "No live or upcoming sessions right now.", invites: "You have no personal invitations.", past: "No past sessions yet." }[tab];
  return (
    <>
      <PageHeader title="Sessions" subtitle="Classes, conferences and recordings you can access." />
      <Tabs tabs={[["upcoming", `Live and upcoming (${lists.upcoming.length})`], ["invites", `Invitations (${lists.invites.length})`], ["past", "Past sessions and recordings"]]} value={tab} onChange={setTab} />
      {list.length === 0 ? <Card><Empty>{empty}</Empty></Card> : <div className="grid gap-4 xl:grid-cols-2">{list.map((s) => <SessionCard key={s.id} s={s} />)}</div>}
    </>
  );
}
