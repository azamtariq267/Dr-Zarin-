import { useState } from "react";
import Modal from "../Modal";
import { Alert, Button, Field, inputCls, useFetch } from "../ui";
import { api } from "../../lib/api";
import { todayISO } from "../../lib/schedule";

const TYPES = [["lecture", "Trainee lecture"], ["training", "Surgical training class"], ["conference", "Medical conference"], ["awareness", "Public awareness session"], ["patient-education", "Patient education session"], ["consultation", "Doctor-patient consultation"], ["other", "Other"]];
const ACCESS = [["public", "Public", "Anyone can join or watch."], ["trainees", "Registered trainees", "Only signed-in, approved trainee accounts."], ["selected", "Selected participants", "Only the trainees you choose. Access applies to this session only."]];
const REC = [["none", "No recording shared"], ["public", "Public"], ["trainees", "Registered trainees"], ["selected", "Selected participants"]];

export default function SessionForm({ session, zoom, livekit, onClose, onSaved }) {
  const edit = !!session;
  const trainees = useFetch("/doctor/trainees");
  const [f, setF] = useState({ title: session?.title || "", description: session?.description || "", type: session?.type || "lecture", presenter: session?.presenter || "", date: session?.date || "", time: session ? session.startAt.slice(11, 16) : "17:00", durationMin: session?.durationMin || 60, access: session?.access || "trainees", chatEnabled: session?.chatEnabled ?? true, recordingAccess: session?.recordingAccess || "none" });
  const [meeting, setMeeting] = useState(zoom ? "zoom" : livekit ? "livekit" : "later"); const [url, setUrl] = useState("");
  const [ids, setIds] = useState([]); const [q, setQ] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const people = (trainees.data || []).filter((t) => t.status === "approved" && t.verified && `${t.name} ${t.institution} ${t.email}`.toLowerCase().includes(q.toLowerCase()));

  const save = async (status) => {
    setErr("");
    if (f.title.trim().length < 3) return setErr("Enter a session title.");
    if (!f.date || !f.time) return setErr("Choose the start date and time.");
    if (!edit && status === "scheduled" && f.date < todayISO()) return setErr("The start date cannot be in the past.");
    if (!edit && f.access === "selected" && status === "scheduled" && !ids.length) return setErr("Select at least one participant, or save as a draft.");
    if (!edit && status === "scheduled" && meeting === "later") return setErr("Create a Zoom or LiveKit meeting, or provide an HTTPS meeting link before publishing.");
    if (meeting === "link" && !/^https:\/\/\S+$/i.test(url.trim())) return setErr("Enter a valid https meeting link.");
    setBusy(status);
    try {
      const body = { ...f, durationMin: Number(f.durationMin) };
      const r = edit ? await api(`/doctor/sessions/${session.id}`, { method: "PUT", body }) : await api("/doctor/sessions", { method: "POST", body: { ...body, status, participantIds: ids, createMeeting: meeting === "zoom" || meeting === "livekit", meetingProvider: meeting, meetingUrl: meeting === "link" ? url.trim() : undefined } });
      onSaved(r);
    } catch (e) { setErr(e.message); } finally { setBusy(""); }
  };

  return (
    <Modal open onClose={onClose} title={edit ? "Edit or postpone session" : "New session"} wide>
      <div className="space-y-4">
        <Field label="Title" required><input value={f.title} onChange={set("title")} maxLength={190} className={inputCls()} /></Field>
        <Field label="Description"><textarea rows={3} value={f.description} onChange={set("description")} className={inputCls()} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Session type"><select value={f.type} onChange={set("type")} className={inputCls()}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Host or presenter"><input value={f.presenter} onChange={set("presenter")} placeholder="Prof. Dr. Muhammad Zarin" className={inputCls()} /></Field>
          <Field label="Start date" required><input type="date" value={f.date} onChange={set("date")} className={inputCls()} /></Field>
          <Field label="Start time (Pakistan time)" required><input type="time" value={f.time} onChange={set("time")} className={inputCls()} /></Field>
          <Field label="Expected duration (minutes)"><input type="number" min={5} max={600} value={f.durationMin} onChange={set("durationMin")} className={inputCls()} /></Field>
          <Field label="Recording is visible to"><select value={f.recordingAccess} onChange={set("recordingAccess")} className={inputCls()}>{REC.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Who can join</legend>
          <div className="grid gap-2 sm:grid-cols-3">{ACCESS.map(([k, l, d]) => <label key={k} className={`cursor-pointer rounded-lg border p-3 text-sm transition ${f.access === k ? "border-purple-500 bg-purple-50 dark:bg-purple-500/10" : "border-slate-200 dark:border-slate-700"}`}><input type="radio" name="access" value={k} checked={f.access === k} onChange={set("access")} className="sr-only" /><span className="block font-medium">{l}</span><span className="theme-muted block text-xs">{d}</span></label>)}</div>
        </fieldset>
        {!edit && f.access === "selected" && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Participants ({ids.length} selected)</legend>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search approved trainees" aria-label="Search trainees" className={`${inputCls()} mb-2`} />
            <ul className="max-h-44 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">{people.length === 0 ? <li className="theme-muted p-3 text-sm">No approved trainees found.</li> : people.map((t) => <li key={t.id}><label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><input type="checkbox" checked={ids.includes(t.id)} onChange={() => setIds(ids.includes(t.id) ? ids.filter((x) => x !== t.id) : [...ids, t.id])} className="size-4 accent-purple-600" /><span>{t.name}<span className="theme-muted block text-xs">{t.institution}</span></span></label></li>)}</ul>
          </fieldset>
        )}
        {!edit && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Video meeting</legend>
            <div className="space-y-2 text-sm">
              <label className="flex items-center gap-2"><input type="radio" name="mt" checked={meeting === "zoom"} disabled={!zoom} onChange={() => setMeeting("zoom")} className="accent-purple-600" />Create a Zoom meeting automatically {!zoom && <span className="theme-muted text-xs">(Zoom is not connected on the server)</span>}</label>
              <label className="flex items-center gap-2"><input type="radio" name="mt" checked={meeting === "livekit"} disabled={!livekit} onChange={() => setMeeting("livekit")} className="accent-purple-600" />Create a LiveKit WebRTC room {!livekit && <span className="theme-muted text-xs">(LiveKit is not connected on the server)</span>}</label>
              <label className="flex items-center gap-2"><input type="radio" name="mt" checked={meeting === "link"} onChange={() => setMeeting("link")} className="accent-purple-600" />I will paste a meeting link</label>
              {meeting === "link" && <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://zoom.us/j/..." aria-label="Meeting link" className={inputCls()} />}
              <label className="flex items-center gap-2"><input type="radio" name="mt" checked={meeting === "later"} onChange={() => setMeeting("later")} className="accent-purple-600" />Add the meeting later</label>
            </div>
          </fieldset>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.chatEnabled} onChange={set("chatEnabled")} className="size-4 accent-purple-600" />Allow chat during the session (uses the meeting provider's chat)</label>
        {edit && <p className="theme-muted text-xs">Changing the date or time postpones the session and invited trainees are notified. Zoom meetings are updated automatically.</p>}
        <Alert>{err}</Alert>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {edit ? <Button loading={busy === "edit"} onClick={() => save("edit")}>Save changes</Button> : <><Button variant="secondary" loading={busy === "draft"} onClick={() => save("draft")}>Save as draft</Button><Button loading={busy === "scheduled"} onClick={() => save("scheduled")}>Publish session</Button></>}
        </div>
      </div>
    </Modal>
  );
}
