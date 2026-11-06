import { useState } from "react";
import { Sparkles } from "lucide-react";
import Modal from "./Modal";
import { Alert, Button } from "./ui";
import { api } from "../lib/api";

// "Enhance with AI": the original text is kept until the user accepts. Always editable; falls back to manual editing if AI is off.
export default function EnhanceButton({ text, context = "website", onAccept, className = "" }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [res, setRes] = useState(null); const [edit, setEdit] = useState("");
  const run = async () => {
    setErr(""); setBusy(true);
    try { const r = await api("/ai/enhance", { method: "POST", body: { text, context } }); setRes(r); setEdit(r.suggestion); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className={className}>
      <Button variant="outline" onClick={run} loading={busy} disabled={(text || "").trim().length < 5} title={(text || "").trim().length < 5 ? "Write a few words first" : "Improve wording with AI"}><Sparkles size={15} /> Enhance with AI</Button>
      {err && <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">{err}</p>}
      {res && (
        <Modal open onClose={() => setRes(null)} title="Review AI suggestion" wide>
          <div className="space-y-4">
            <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Your original</p><p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">{res.original}</p></div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Suggested wording (you can edit it)<textarea value={edit} onChange={(e) => setEdit(e.target.value)} rows={5} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm font-normal normal-case tracking-normal text-slate-900 outline-none focus:ring-2 focus:ring-purple-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-white" /></label>
            <Alert tone="amber">AI only rewrites wording. Check that no facts, qualifications or medical claims were added before accepting.</Alert>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRes(null)}>Keep my original</Button><Button onClick={() => { onAccept(edit.trim()); setRes(null); }} disabled={!edit.trim()}>Use this text</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
