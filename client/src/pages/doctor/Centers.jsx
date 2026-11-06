import { useState } from "react";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Empty, Field, PageHeader, Spinner, inputCls, useFetch } from "../../components/ui";
import ConfirmDialog from "../../components/ConfirmDialog";
import { api } from "../../lib/api";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const blank = () => ({ name: "", city: "Peshawar", address: "", mapQuery: "", phone: "", active: true, schedule: DAYS.map((day) => ({ day, hours: "Closed", type: "Closed" })) });

function CenterForm({ initial, onCancel, onSaved }) {
  const [f, setF] = useState(initial);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const day = (i, k, v) => setF({ ...f, schedule: f.schedule.map((s, n) => (n === i ? { ...s, [k]: v } : s)) });
  const save = async (e) => {
    e.preventDefault(); setErr("");
    if (f.name.trim().length < 3 || f.address.trim().length < 5) return setErr("Enter the center name and its full address.");
    setBusy(true);
    try {
      const body = { ...f, name: f.name.trim(), address: f.address.trim(), mapQuery: f.mapQuery.trim() || `${f.name.trim()} ${f.city}` };
      await api(f.id ? `/centers/${f.id}` : "/centers", { method: f.id ? "PUT" : "POST", body });
      onSaved();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <Card className="mb-6">
      <form onSubmit={save} noValidate>
        <h2 className="font-semibold">{f.id ? "Edit center" : "Add medical center"}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Hospital / center name" required><input value={f.name} onChange={set("name")} className={inputCls()} /></Field>
          <Field label="City"><input value={f.city} onChange={set("city")} className={inputCls()} /></Field>
          <div className="sm:col-span-2"><Field label="Full address" required><input value={f.address} onChange={set("address")} className={inputCls()} /></Field></div>
          <Field label="Contact number"><input value={f.phone} onChange={set("phone")} inputMode="tel" className={inputCls()} /></Field>
          <Field label="Map search text" hint="Used for the map shown to patients, e.g. the hospital name and city"><input value={f.mapQuery} onChange={set("mapQuery")} className={inputCls()} /></Field>
        </div>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">Consultation days and hours</legend>
          <div className="space-y-2">
            {f.schedule.map((s, i) => (
              <div key={s.day} className="grid items-center gap-2 sm:grid-cols-[110px_1fr_1fr]">
                <span className="text-sm font-medium">{s.day}</span>
                <input aria-label={`${s.day} hours`} value={s.hours} onChange={(e) => day(i, "hours", e.target.value)} placeholder="9:00 AM - 2:00 PM or Closed" className={inputCls()} />
                <input aria-label={`${s.day} service`} value={s.type} onChange={(e) => day(i, "type", e.target.value)} placeholder="Service" className={inputCls()} />
              </div>
            ))}
          </div>
        </fieldset>
        <label className="mt-5 flex items-center gap-3 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-purple-600" />Active (visible to patients and available for booking)</label>
        <div className="mt-4"><Alert>{err}</Alert></div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button type="submit" loading={busy}>Save center</Button></div>
      </form>
    </Card>
  );
}

export default function Centers() {
  const { data, loading, error, reload } = useFetch("/centers/manage");
  const [form, setForm] = useState(null); const [del, setDel] = useState(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  if (loading) return <Spinner />;
  const done = (m) => { setForm(null); setMsg(m); reload(); };
  const toggle = async (c) => { await api(`/centers/${c.id}`, { method: "PUT", body: { active: c.active === false } }); reload(); };
  const remove = async () => { setBusy(true); try { await api(`/centers/${del.id}`, { method: "DELETE" }); setDel(null); done("Center deleted."); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader title="Medical Centers" subtitle="Centers shown on the public website and offered to patients when booking." action={!form && <Button onClick={() => { setMsg(""); setForm(blank()); }}><Plus size={16} /> Add center</Button>} />
      {form && <CenterForm initial={form} onCancel={() => setForm(null)} onSaved={() => done(form.id ? "Center updated." : "Center added.")} />}
      <Alert tone="green">{msg}</Alert><Alert>{error}</Alert>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {data?.length === 0 ? <Card className="lg:col-span-2"><Empty>No centers yet. Add the first one.</Empty></Card> : data?.map((c) => (
          <Card key={c.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><h2 className="font-semibold">{c.name}</h2><p className="theme-muted mt-1 flex gap-1.5 text-sm"><MapPin size={15} className="mt-0.5 shrink-0" />{c.address}</p></div>
              <Badge tone={c.active === false ? "gray" : "green"}>{c.active === false ? "Inactive" : "Active"}</Badge>
            </div>
            <p className="theme-muted mt-3 text-xs">{c.schedule.filter((s) => !/closed/i.test(s.hours)).map((s) => s.day.slice(0, 3)).join(", ") || "No consultation days set"}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="md" onClick={() => { setMsg(""); setForm(c); }}><Pencil size={15} /> Edit</Button>
              <Button variant="ghost" onClick={() => toggle(c)}>{c.active === false ? "Enable" : "Disable"}</Button>
              <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => setDel(c)}><Trash2 size={15} /> Delete</Button>
            </div>
          </Card>
        ))}
      </div>
      <ConfirmDialog open={!!del} title="Delete this center?" message={`“${del?.name}” will be removed from the website. Existing appointments keep their recorded center name.`} busy={busy} onConfirm={remove} onCancel={() => setDel(null)} />
    </>
  );
}
