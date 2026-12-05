import { useState } from "react";
import { Plus } from "lucide-react";
import { Alert, Button, Card, Empty, PageHeader, Spinner, Tabs, inputCls, useFetch } from "../../components/ui";
import ConfirmDialog from "../../components/ConfirmDialog";
import Modal from "../../components/Modal";
import SessionCard from "../../components/SessionCard";
import SessionForm from "../../components/sessions/SessionForm";
import ParticipantsDialog from "../../components/sessions/ParticipantsDialog";
import { api } from "../../lib/api";

function RecordingDialog({ s, onClose, onSaved }) {
  const [url, setUrl] = useState(s.recordingUrl || ""); const [access, setAccess] = useState(s.recordingAccess === "none" ? s.access : s.recordingAccess || s.access); const [summary, setSummary] = useState(s.summary || "");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); setErr(""); try { await api(`/doctor/sessions/${s.id}/recording`, { method: "PUT", body: { recordingUrl: url, recordingAccess: access, summary } }); onSaved(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title="Recording and summary">
      <div className="space-y-3">
        <label className="block text-sm font-medium">Recording link (https)<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… (Zoom cloud recording, YouTube, Drive)" className={`${inputCls()} mt-1.5`} /></label>
        <label className="block text-sm font-medium">Who can watch<select value={access} onChange={(e) => setAccess(e.target.value)} className={`${inputCls()} mt-1.5`}><option value="public">Public</option><option value="trainees">Registered trainees</option><option value="selected">Selected participants</option></select></label>
        <label className="block text-sm font-medium">Summary<textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className={`${inputCls()} mt-1.5`} /></label>
        <p className="theme-muted text-xs">Only share recordings you are authorised to publish. Do not include identifiable patients without consent. Leave the link empty to remove the recording.</p>
        <Alert>{err}</Alert>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></div>
      </div>
    </Modal>
  );
}

export default function Sessions() {
  const { data, loading, reload } = useFetch("/doctor/sessions"); const integ = useFetch("/doctor/integrations");
  const [tab, setTab] = useState("upcoming"); const [form, setForm] = useState(null); const [parts, setParts] = useState(null); const [rec, setRec] = useState(null);
  const [confirm, setConfirm] = useState(null); const [note, setNote] = useState(null); const [busy, setBusy] = useState(false); const [url, setUrl] = useState({});
  if (loading && !data) return <Spinner />;
  const list = (data || []).filter((s) => ({ upcoming: ["scheduled", "live"].includes(s.status), draft: s.status === "draft", past: ["completed", "cancelled"].includes(s.status), all: true })[tab]).sort((a, b) => (tab === "past" ? b.startAt.localeCompare(a.startAt) : a.startAt.localeCompare(b.startAt)));
  const show = (r, text) => { setNote(r?.meetingError ? { tone: "amber", text: `Draft saved, but not published or sent to invitees. Meeting setup failed: ${r.meetingError}` } : r?.warning ? { tone: "amber", text: r.warning } : { tone: "green", text }); reload(); };
  const call = async (path, body, text, method = "POST") => { try { show(await api(path, { method, body }), text); } catch (e) { setNote({ tone: "red", text: e.message }); } };
  const run = async () => { setBusy(true); try { await confirm.fn(); } finally { setBusy(false); setConfirm(null); } };

  return (
    <>
      <PageHeader title="Live sessions" subtitle="Schedule classes, conferences and public sessions, and manage who can join." action={<Button onClick={() => { setNote(null); setForm({}); }}><Plus size={16} /> New session</Button>} />
      <Tabs tabs={[["upcoming", "Upcoming and live"], ["draft", "Drafts"], ["past", "Past"], ["all", "All"]]} value={tab} onChange={setTab} />
      {note && <div className="mb-3"><Alert tone={note.tone}>{note.text}</Alert></div>}
      {list.length === 0 ? <Card><Empty>No sessions here yet.</Empty></Card> : (
        <div className="grid gap-4 xl:grid-cols-2">{list.map((s) => (
          <div key={s.id} className="space-y-2">
            <SessionCard s={{ ...s, joinUrl: null }} />
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 text-xs dark:border-slate-800 dark:bg-slate-900/50">
              {s.status === "draft" && <Button size="md" onClick={() => call(`/doctor/sessions/${s.id}/publish`, {}, "Session published and invitees notified.")}>Publish</Button>}
              {s.status === "scheduled" && <Button size="md" disabled={!s.hasMeeting} title={s.hasMeeting ? "" : "Add a meeting first"} onClick={() => call(`/doctor/sessions/${s.id}/start`, {}, "Session is live. Open the host link to begin.")}>Start session</Button>}
              {s.status === "live" && <><a href={s.meeting?.hostUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-purple-600 px-3 py-2 text-sm font-medium text-white hover:bg-purple-700">Open host link</a><Button variant="danger" onClick={() => setConfirm({ title: "End this session?", message: "Participants can no longer join. You can add a recording afterwards.", label: "End session", fn: () => call(`/doctor/sessions/${s.id}/end`, {}, "Session ended.") })}>End</Button></>}
              {["draft", "scheduled"].includes(s.status) && <Button variant="outline" onClick={() => { setNote(null); setForm(s); }}>Edit / postpone</Button>}
              {s.access === "selected" && !["completed", "cancelled"].includes(s.status) && <Button variant="outline" onClick={() => setParts(s)}>Participants ({s.participantCount})</Button>}
              {s.status === "completed" && <Button variant="outline" onClick={() => setRec(s)}>Recording</Button>}
              {["draft", "scheduled"].includes(s.status) && <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => setConfirm({ title: "Cancel this session?", message: s.status === "scheduled" ? "Invitees are notified and the provider meeting is cancelled if supported." : "The draft is marked cancelled.", label: "Cancel session", fn: () => call(`/doctor/sessions/${s.id}/cancel`, {}, "Session cancelled.") })}>Cancel</Button>}
              {s.status !== "live" && <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => setConfirm({ title: "Delete this session?", message: "It disappears from every list. Its provider meeting is deleted if supported.", label: "Delete", fn: () => call(`/doctor/sessions/${s.id}`, undefined, "Session deleted.", "DELETE") })}>Delete</Button>}
            </div>
            {!["completed", "cancelled"].includes(s.status) && (s.meeting ? <p className="theme-muted px-1 text-xs">{s.meeting.provider === "zoom" ? "Zoom meeting ready" : s.meeting.provider === "livekit" ? "LiveKit WebRTC room ready" : "Manual meeting link"} · {s.meeting.status}. {s.access === "public" ? "Public join link shown on the website." : ""}</p> : (
              <div className="flex flex-wrap items-center gap-2 px-1 text-xs">
                <span className="theme-muted">No meeting yet.</span>
                {integ.data?.zoom && <Button variant="secondary" onClick={() => call(`/doctor/sessions/${s.id}/meeting`, {}, "Zoom meeting created.")}>Create Zoom meeting</Button>}
                {integ.data?.livekit && <Button variant="secondary" onClick={() => call(`/doctor/sessions/${s.id}/meeting`, { provider: "livekit" }, "LiveKit room created.")}>Create LiveKit room</Button>}
                <input value={url[s.id] || ""} onChange={(e) => setUrl({ ...url, [s.id]: e.target.value })} placeholder="Paste https:// meeting link" aria-label="Meeting link" className={`${inputCls()} !w-56`} />
                <Button variant="outline" disabled={!url[s.id]} onClick={() => call(`/doctor/sessions/${s.id}/meeting`, { joinUrl: url[s.id] }, "Meeting link saved.")}>Save link</Button>
              </div>))}
          </div>))}</div>)}
      {form && <SessionForm session={form.id ? form : null} zoom={!!integ.data?.zoom} livekit={!!integ.data?.livekit} onClose={() => setForm(null)} onSaved={(r) => { setForm(null); show(r, form.id ? "Session updated." : r.status === "draft" ? "Draft saved." : "Session published."); }} />}
      {parts && <ParticipantsDialog session={parts} onClose={() => setParts(null)} onSaved={() => { setParts(null); setNote({ tone: "green", text: "Participants updated." }); reload(); }} />}
      {rec && <RecordingDialog s={rec} onClose={() => setRec(null)} onSaved={() => { setRec(null); setNote({ tone: "green", text: "Recording details saved." }); reload(); }} />}
      <ConfirmDialog open={!!confirm} title={confirm?.title} message={confirm?.message} confirmLabel={confirm?.label} busy={busy} onConfirm={run} onCancel={() => setConfirm(null)} />
    </>
  );
}
