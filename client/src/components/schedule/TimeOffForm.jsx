import { useState } from "react";
import { Alert, Button, Field, inputCls } from "../ui";
import { api } from "../../lib/api";
import { REASONS, addDays, fmtRange, monthEnd, monthStart, todayISO, weekStart } from "../../lib/schedule";

const SCOPES = [["day", "This day"], ["week", "Whole week"], ["month", "Whole month"], ["range", "Date range"]];

// Marks dates unavailable. A reason is required so the calendar always explains why a day is closed.
export default function TimeOffForm({ date = todayISO(), centers, initialScope = "day", onSaved, onCancel }) {
  const [scope, setScope] = useState(initialScope);
  const [from, setFrom] = useState(date); const [to, setTo] = useState(date);
  const [centerId, setCenterId] = useState(""); const [reason, setReason] = useState(""); const [note, setNote] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);

  const span = scope === "day" ? [date, date] : scope === "week" ? [weekStart(date), addDays(weekStart(date), 6)] : scope === "month" ? [monthStart(date), monthEnd(date)] : [from, to];
  const save = async (e) => {
    e.preventDefault(); setErr("");
    if (!reason) return setErr("Choose a reason.");
    if (reason === "Other" && note.trim().length < 3) return setErr("Add a short note when the reason is Other.");
    if (span[0] > span[1]) return setErr("The end date must be on or after the start date.");
    setBusy(true);
    try { const r = await api("/doctor/availability/exceptions", { method: "POST", body: { from: span[0], to: span[1], reason, note, centerId: centerId || null } }); onSaved(r); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Applies to</legend>
        <div className="flex flex-wrap gap-2">
          {SCOPES.map(([k, l]) => <label key={k} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm transition ${scope === k ? "border-purple-500 bg-purple-50 font-medium text-purple-700 dark:bg-purple-500/15 dark:text-purple-200" : "border-slate-200 dark:border-slate-700"}`}><input type="radio" name="scope" value={k} checked={scope === k} onChange={() => setScope(k)} className="sr-only" />{l}</label>)}
        </div>
      </fieldset>
      {scope === "range" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} className={inputCls()} /></Field>
          <Field label="To"><input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} className={inputCls()} /></Field>
        </div>
      )}
      <p className="theme-muted text-sm" aria-live="polite">Dates: <b className="text-slate-800 dark:text-slate-100">{fmtRange(span[0], span[1])}</b></p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Center"><select value={centerId} onChange={(e) => setCenterId(e.target.value)} className={inputCls()}><option value="">All centers</option>{centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Reason" required><select value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls(!reason && err)}><option value="">Select a reason</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
      </div>
      <Field label={reason === "Other" ? "Note (required)" : "Note (optional)"}><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Laparoscopic list at KTH" className={inputCls()} /></Field>
      <Alert>{err}</Alert>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button type="submit" loading={busy}>Mark unavailable</Button></div>
    </form>
  );
}
