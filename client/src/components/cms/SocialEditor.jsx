import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Alert, Button, inputCls } from "../ui";
import { api } from "../../lib/api";

const NAMES = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", x: "X (Twitter)", whatsapp: "WhatsApp", linkedin: "LinkedIn", website: "Website", other: "Other" };

export default function SocialEditor({ links, platforms, onChange }) {
  const [rows, setRows] = useState(links); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [add, setAdd] = useState({ platform: platforms[0], label: "", url: "https://", enabled: true });
  const run = async (fn, text) => { setErr(""); setMsg(""); try { const l = await fn(); setRows(l); onChange?.(l); if (text) setMsg(text); } catch (e) { setErr(e.message); } };
  const set = (id, k, v) => setRows(rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  const move = (i, d) => { const ids = rows.map((r) => r.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; run(() => api("/staff/social/order", { method: "PUT", body: { ids } })); };
  return (
    <div className="space-y-3">
      {rows.length === 0 && <p className="theme-muted rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm dark:border-slate-700">No social links yet.</p>}
      {rows.map((r, i) => (
        <div key={r.id} className="grid gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800 lg:grid-cols-[150px_1fr_2fr_auto]">
          <select aria-label="Platform" value={r.platform} onChange={(e) => set(r.id, "platform", e.target.value)} className={inputCls()}>{platforms.map((p) => <option key={p} value={p}>{NAMES[p]}</option>)}</select>
          <input aria-label="Label" value={r.label} onChange={(e) => set(r.id, "label", e.target.value)} placeholder="Label" className={inputCls()} />
          <input aria-label="URL" value={r.url} onChange={(e) => set(r.id, "url", e.target.value)} className={inputCls()} />
          <div className="flex items-center gap-1">
            <label className="mr-1 flex items-center gap-1.5 text-xs"><input type="checkbox" checked={r.enabled} onChange={(e) => set(r.id, "enabled", e.target.checked)} className="size-4 accent-purple-600" />On</label>
            <Button variant="outline" onClick={() => run(() => api(`/staff/social/${r.id}`, { method: "PUT", body: r }), "Link saved.")}>Save</Button>
            <Button variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></Button><Button variant="ghost" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></Button>
            <Button variant="ghost" className="text-red-600" aria-label="Delete link" onClick={() => run(() => api(`/staff/social/${r.id}`, { method: "DELETE" }), "Link deleted.")}><Trash2 size={15} /></Button>
          </div>
        </div>))}
      <div className="grid gap-2 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700 lg:grid-cols-[150px_1fr_2fr_auto]">
        <select aria-label="New platform" value={add.platform} onChange={(e) => setAdd({ ...add, platform: e.target.value })} className={inputCls()}>{platforms.map((p) => <option key={p} value={p}>{NAMES[p]}</option>)}</select>
        <input aria-label="New label" value={add.label} onChange={(e) => setAdd({ ...add, label: e.target.value })} placeholder="Label" className={inputCls()} />
        <input aria-label="New URL" value={add.url} onChange={(e) => setAdd({ ...add, url: e.target.value })} className={inputCls()} />
        <Button onClick={() => run(async () => { const l = await api("/staff/social", { method: "POST", body: add }); setAdd({ ...add, label: "", url: "https://" }); return l; }, "Link added.")}><Plus size={15} /> Add</Button>
      </div>
      <Alert>{err}</Alert><Alert tone="green">{msg}</Alert>
    </div>
  );
}
