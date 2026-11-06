import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button, inputCls } from "../ui";

// Edits an ordered list of records (qualifications, services, statistics ...): add, edit, reorder, delete.
export default function ListEditor({ items, onChange, fields, blank, max = 20, addLabel = "Add entry", noun = "entry" }) {
  const set = (i, k, v) => onChange(items.map((x, n) => (n === i ? { ...x, [k]: v } : x)));
  const move = (i, d) => { const a = [...items]; [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a); };
  return (
    <div className="space-y-3">
      {items.length === 0 && <p className="theme-muted rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm dark:border-slate-700">No {noun}s yet.</p>}
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="grid gap-2 sm:grid-cols-2">{fields.map((f) => <label key={f.key} className={`text-xs font-medium text-slate-500 dark:text-slate-400 ${f.wide ? "sm:col-span-2" : ""}`}>{f.label}{f.area ? <textarea rows={2} value={it[f.key] || ""} onChange={(e) => set(i, f.key, e.target.value)} className={`${inputCls()} mt-1`} /> : <input value={it[f.key] || ""} onChange={(e) => set(i, f.key, e.target.value)} className={`${inputCls()} mt-1`} />}</label>)}</div>
          <div className="mt-2 flex justify-end gap-1"><Button variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></Button><Button variant="ghost" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></Button><Button variant="ghost" className="text-red-600" aria-label={`Delete ${noun} ${i + 1}`} onClick={() => onChange(items.filter((_, n) => n !== i))}><Trash2 size={15} /></Button></div>
        </div>))}
      <Button variant="outline" disabled={items.length >= max} onClick={() => onChange([...items, { ...blank }])}><Plus size={15} /> {addLabel}</Button>
    </div>
  );
}
