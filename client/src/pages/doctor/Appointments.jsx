import { Fragment, useState } from "react";
import { CalendarPlus, Video } from "lucide-react";
import { Alert, Badge, Button, Card, Empty, PageHeader, Spinner, Table, Tabs, Td, fmtDate, inputCls, useFetch } from "../../components/ui";
import Avatar from "../../components/Avatar";
import ConfirmDialog from "../../components/ConfirmDialog";
import ScheduleDialog from "../../components/appointments/ScheduleDialog";
import PostponeDialog from "../../components/appointments/PostponeDialog";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { todayISO } from "../../lib/schedule";

function MeetingPanel({ a, zoom, onChanged, onMsg }) {
  const [url, setUrl] = useState(""); const [busy, setBusy] = useState("");
  const run = async (key, fn) => { setBusy(key); try { const r = await fn(); onMsg(r?.warning ? { tone: "amber", text: r.warning } : null); onChanged(); } catch (e) { onMsg({ tone: "red", text: e.message }); } finally { setBusy(""); } };
  const open = ["pending", "confirmed", "checked-in"].includes(a.status);
  const m = a.meeting;
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-500/30 dark:bg-sky-500/10">
      <p className="flex items-center gap-2 text-sm font-semibold"><Video size={16} aria-hidden /> Video meeting</p>
      {m ? (
        <div className="mt-2 space-y-2 text-sm">
          <p>{m.provider === "zoom" ? "Zoom meeting created" : "Meeting link added manually"} · {m.status}</p>
          <div className="flex flex-wrap gap-2">
            <a href={m.hostUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-purple-700">Start meeting (host)</a>
            <button type="button" onClick={() => navigator.clipboard?.writeText(m.joinUrl)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-600">Copy patient link</button>
            {open && <button type="button" disabled={busy === "del"} onClick={() => run("del", () => api(`/doctor/appointments/${a.id}/meeting`, { method: "DELETE" }))} className="rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400">Remove meeting</button>}
          </div>
          {m.passcode && <p className="theme-muted text-xs">Passcode {m.passcode}. The patient sees the link only after you confirm.</p>}
        </div>
      ) : open ? (
        <div className="mt-2 space-y-3 text-sm">
          <p className="theme-muted">{a.status === "pending" ? "A Zoom meeting is created automatically when you accept." : "No meeting yet."}</p>
          <div className="flex flex-wrap items-center gap-2">
            {zoom && a.status !== "pending" && <Button size="md" loading={busy === "zoom"} onClick={() => run("zoom", () => api(`/doctor/appointments/${a.id}/meeting`, { method: "POST", body: {} }))}>Create Zoom meeting</Button>}
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="…or paste a Zoom / Meet link (https://)" className={`${inputCls()} !w-72 max-w-full`} aria-label="Meeting link" />
            <Button variant="outline" disabled={!url} loading={busy === "link"} onClick={() => run("link", () => api(`/doctor/appointments/${a.id}/meeting`, { method: "POST", body: { joinUrl: url } }).then((r) => { setUrl(""); return r; }))}>Save link</Button>
          </div>
          {!zoom && <p className="theme-muted text-xs">Zoom is not connected on the server, so paste a link from your own Zoom account.</p>}
        </div>
      ) : <p className="theme-muted mt-2 text-sm">This appointment is closed.</p>}
    </div>
  );
}

function History({ id }) {
  const { data, loading } = useFetch(`/doctor/appointments/${id}/history`);
  if (loading) return <p className="theme-muted text-xs">Loading history…</p>;
  return <ol className="space-y-1 text-xs">{data?.map((e, i) => <li key={i} className="theme-muted"><b className="text-slate-700 dark:text-slate-200">{e.action.replace("status:", "→ ")}</b> by {e.actor || "system"} · {new Date(e.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}{e.details?.to ? ` · to ${e.details.to.date} ${e.details.to.time}` : ""}</li>)}</ol>;
}

export default function Appointments() {
  const { user } = useAuth();
  const { data, loading, reload } = useFetch("/doctor/appointments");
  const centers = useFetch("/centers"); const integ = useFetch("/doctor/integrations");
  const [tab, setTab] = useState("pending"); const [date, setDate] = useState(""); const [loc, setLoc] = useState(""); const [view, setView] = useState(null); const [hist, setHist] = useState(null);
  const [schedule, setSchedule] = useState(false); const [postpone, setPostpone] = useState(null); const [del, setDel] = useState(null); const [cancelling, setCancelling] = useState(null);
  const [note, setNote] = useState(null); const [busy, setBusy] = useState(false);
  if (loading && !data) return <Spinner />;
  const today = todayISO();
  const rows = (data || []).filter((a) => (tab === "all" || (tab === "upcoming" ? ["confirmed", "checked-in", "in-consultation"].includes(a.status) && a.date >= today : tab === "cancelled" ? ["cancelled", "no-show"].includes(a.status) : a.status === tab)) && (!date || a.date === date) && (!loc || (loc === "online" ? a.mode === "online" : a.center === loc)));
  const result = (r, okText) => { const msg = r?.meetingError ? { tone: "amber", text: `${okText} The Zoom meeting could not be created: ${r.meetingError}` } : r?.warning ? { tone: "amber", text: r.warning } : { tone: "green", text: okText }; setNote(msg); reload(); };
  const act = async (a, status, okText) => { try { result(await api(`/doctor/appointments/${a.id}`, { method: "PATCH", body: { status } }), okText); } catch (e) { setNote({ tone: "red", text: e.message }); } };
  const remove = async () => { setBusy(true); try { const r = await api(`/doctor/appointments/${del.id}`, { method: "DELETE" }); setDel(null); result(r, "Appointment deleted."); } catch (e) { setDel(null); setNote({ tone: "red", text: e.message }); } finally { setBusy(false); } };
  const cancel = async () => { setBusy(true); try { const r = await api(`/doctor/appointments/${cancelling.id}`, { method: "PATCH", body: { status: "cancelled" } }); setCancelling(null); result(r, "Appointment cancelled and the patient notified."); } catch (e) { setCancelling(null); setNote({ tone: "red", text: e.message }); } finally { setBusy(false); } };
  const btn = "rounded-md px-2 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800";

  return (
    <>
      <PageHeader title="Appointment Management" subtitle="Accept, postpone, cancel or schedule appointments and their Zoom meetings." action={<Button onClick={() => { setNote(null); setSchedule(true); }}><CalendarPlus size={16} /> Schedule appointment</Button>} />
      {integ.data && <p className={`mb-3 flex items-center gap-2 text-xs ${integ.data.zoom ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}><Video size={14} aria-hidden />{integ.data.zoom ? "Zoom is connected: meetings are created automatically." : "Zoom is not connected on the server. Online appointments use links you paste."}</p>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={[["all", "All"], ["upcoming", "Upcoming"], ["pending", "Pending"], ["completed", "Completed"], ["cancelled", "Cancelled"]]} value={tab} onChange={setTab} />
        <div className="flex flex-wrap gap-2"><input type="date" aria-label="Filter by date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls()} /><select aria-label="Filter by location" value={loc} onChange={(e) => setLoc(e.target.value)} className={inputCls()}><option value="">All locations</option><option value="online">Online (Zoom)</option>{centers.data?.map((c) => <option key={c.id}>{c.name}</option>)}</select></div>
      </div>
      {note && <div className="mb-3"><Alert tone={note.tone}>{note.text}</Alert></div>}
      <Card className="!p-2">{rows.length === 0 ? <Empty>No appointments.</Empty> : (
        <Table head={["Patient", "Appt ID", "Date", "Time", "Type", "Visit", "Status", "Actions"]}>{rows.map((a) => (
          <Fragment key={a.id}>
            <tr>
              <Td className="font-medium"><span className="inline-flex items-center gap-2"><Avatar src={a.patientPhotoUrl} name={a.patientName} size={28} />{a.patientName}</span>{a.patientRole === "trainee" && <span className="ml-1.5"><Badge tone="purple">Trainee</Badge></span>}</Td>
              <Td className="font-mono text-xs">{a.id}</Td><Td>{fmtDate(a.date)}</Td><Td>{a.time}</Td>
              <Td>{a.type}{a.feeWaived && <span className="ml-1.5"><Badge tone="green">No fee</Badge></span>}</Td>
              <Td className="max-w-[190px]">{a.mode === "online" ? <Badge tone="blue">Online · Zoom</Badge> : <span className="block truncate">{a.center}</span>}</Td>
              <Td><Badge>{a.status}</Badge></Td>
              <Td><div className="flex flex-wrap gap-0.5">
                <button className={`${btn} text-purple-700 dark:text-purple-300`} aria-expanded={view === a.id} onClick={() => setView(view === a.id ? null : a.id)}>View</button>
                {a.status === "pending" && <button className={`${btn} text-emerald-700 dark:text-emerald-300`} onClick={() => act(a, "confirmed", "Appointment accepted.")}>Accept</button>}
                {["pending", "confirmed"].includes(a.status) && <button className={btn} onClick={() => { setNote(null); setPostpone(a); }}>Postpone</button>}
                {a.status === "confirmed" && <><button className={btn} onClick={() => act(a, "checked-in", "Patient checked in.")}>Check in</button><button className={btn} onClick={() => act(a, "completed", "Marked completed.")}>Complete</button><button className={btn} onClick={() => act(a, "no-show", "Marked as no-show.")}>No-show</button></>}
                {a.status === "checked-in" && <button className={btn} onClick={() => act(a, "in-consultation", "Consultation started.")}>Start</button>}
                {a.status === "in-consultation" && <button className={btn} onClick={() => act(a, "completed", "Marked completed.")}>Complete</button>}
                {["pending", "confirmed", "checked-in"].includes(a.status) && <button className={`${btn} text-red-600 dark:text-red-400`} onClick={() => setCancelling(a)}>{a.status === "pending" ? "Decline" : "Cancel"}</button>}
                {["pending", "cancelled", "no-show"].includes(a.status) && <button className={`${btn} text-red-600 dark:text-red-400`} onClick={() => setDel(a)}>Delete</button>}
              </div></Td>
            </tr>
            {view === a.id && <tr><Td colSpan={8} className="space-y-3 bg-slate-50 text-sm dark:bg-slate-800/40">
              <p>Patient message: {a.notes || "—"}{a.followUpOf ? ` · Follow-up to ${a.followUpOf}` : ""}{a.patientPhone ? ` · ${a.patientPhone}` : ""}</p>
              {a.mode === "online" && <MeetingPanel a={a} zoom={integ.data?.zoom} onChanged={reload} onMsg={setNote} />}
              <button className="text-xs font-medium text-purple-700 dark:text-purple-300" onClick={() => setHist(hist === a.id ? null : a.id)}>{hist === a.id ? "Hide history" : "Show history"}</button>
              {hist === a.id && <History id={a.id} />}
            </Td></tr>}
          </Fragment>))}</Table>)}
      </Card>
      <ScheduleDialog open={schedule} doctorId={user.id} onClose={() => setSchedule(false)} onSaved={(r) => { setSchedule(false); result(r, "Appointment scheduled and the patient notified."); }} />
      <PostponeDialog appt={postpone} onClose={() => setPostpone(null)} onSaved={(r) => { setPostpone(null); result(r, "Appointment postponed and the patient notified."); }} />
      <ConfirmDialog open={!!cancelling} title={cancelling?.status === "pending" ? "Decline this request?" : "Cancel this appointment?"} message={cancelling ? `${cancelling.patientName} on ${fmtDate(cancelling.date)} at ${cancelling.time}. The patient is notified${cancelling.mode === "online" ? " and the Zoom meeting is deleted" : ""}.` : ""} confirmLabel={cancelling?.status === "pending" ? "Decline" : "Cancel appointment"} busy={busy} onConfirm={cancel} onCancel={() => setCancelling(null)} />
      <ConfirmDialog open={!!del} title="Delete this appointment?" message={del ? `${del.id} for ${del.patientName} will be removed from your lists. The action stays in the audit history.` : ""} busy={busy} onConfirm={remove} onCancel={() => setDel(null)} />
    </>
  );
}
