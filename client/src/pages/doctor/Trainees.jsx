import { useState } from "react";
import { Alert, Badge, Button, Card, Empty, PageHeader, Spinner, Table, Td, fmtDate, useFetch } from "../../components/ui";
import { api } from "../../lib/api";

export default function Trainees() {
  const { data, loading, reload } = useFetch("/doctor/trainees"); const [err, setErr] = useState("");
  if (loading && !data) return <Spinner />;
  const set = async (id, status) => { setErr(""); try { await api(`/doctor/trainees/${id}`, { method: "PATCH", body: { status } }); reload(); } catch (e) { setErr(e.message); } };
  const pending = data.filter((t) => t.status === "pending" && t.verified).length;
  return (
    <>
      <PageHeader title="Trainees" subtitle={pending ? `${pending} account${pending > 1 ? "s" : ""} waiting for approval.` : "Approve who can use the trainee portal."} />
      <Alert>{err}</Alert>
      <Card className="!p-2">{data.length === 0 ? <Empty>No trainee accounts yet.</Empty> : (
        <Table head={["Name", "Institution", "Level", "Contact", "Registered", "Status", "Actions"]}>{data.map((t) => (
          <tr key={t.id}><Td className="font-medium">{t.name}</Td><Td>{t.institution}</Td><Td>{t.trainingLevel || "—"}</Td><Td className="text-xs">{t.email}<br />{t.phone}</Td><Td>{fmtDate(t.createdAt?.slice(0, 10))}</Td>
            <Td><Badge>{t.status === "pending" && !t.verified ? "unverified" : t.status}</Badge></Td>
            <Td><div className="flex gap-1">{t.status !== "approved" && <Button variant="success" onClick={() => set(t.id, "approved")} disabled={!t.verified}>Approve</Button>}{t.status !== "rejected" && <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => set(t.id, "rejected")}>{t.status === "approved" ? "Revoke" : "Reject"}</Button>}</div></Td></tr>))}</Table>)}
      </Card>
    </>
  );
}
