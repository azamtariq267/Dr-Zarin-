import { useRef, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import { Alert, Button } from "../ui";
import { api, assetUrl, upload } from "../../lib/api";

// One branding image (logo, favicon, hero photo, doctor photo): preview, upload/replace, remove.
export default function AssetField({ label, slot, url, hint, onChanged }) {
  const pick = useRef(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const send = async (f) => {
    if (!f) return; setErr(""); setBusy(true);
    try { const fd = new FormData(); fd.append("file", f); await upload(`/staff/site/asset/${slot}`, fd); onChanged(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); setErr(""); try { await api(`/staff/site/asset/${slot}`, { method: "DELETE" }); onChanged(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">{url ? <img src={assetUrl(url)} alt={`${label} preview`} className="size-full object-contain" /> : <span className="theme-muted text-xs">None</span>}</div>
      <div className="min-w-0 flex-1"><p className="text-sm font-medium">{label}</p><p className="theme-muted text-xs">{hint}</p>
        <div className="mt-2 flex flex-wrap gap-2"><input ref={pick} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" aria-label={`Upload ${label}`} onChange={(e) => { send(e.target.files?.[0]); e.target.value = ""; }} /><Button variant="outline" loading={busy} onClick={() => pick.current?.click()}><Upload size={14} /> {url ? "Replace" : "Upload"}</Button>{url && <Button variant="ghost" className="text-red-600" onClick={remove} disabled={busy}><Trash2 size={14} /> Remove</Button>}</div>
        <Alert>{err}</Alert></div>
    </div>
  );
}
