import { useEffect, useRef, useState } from "react";
import { Camera, FileText, Film, ImageIcon, UploadCloud } from "lucide-react";
import Modal from "../Modal";
import CameraModal from "../photo/CameraModal";
import EnhanceButton from "../EnhanceButton";
import { Alert, Button, Field, inputCls } from "../ui";
import { api, assetUrl, uploadProgress } from "../../lib/api";

const VIS = [["public", "Public", "Anyone can see it (when published)."], ["trainees", "Registered trainees", "Only signed-in, approved trainees."], ["private", "Private", "Only staff. Never shown publicly, even if featured."]];
const MB = 1024 * 1024;
const kindOf = (f) => (/^image\//.test(f.type) ? "image" : /^video\//.test(f.type) ? "video" : f.type === "application/pdf" ? "document" : null);

export default function MediaForm({ item, categories, onClose, onSaved, onCategoriesChanged }) {
  const edit = !!item;
  const [file, setFile] = useState(null); const [preview, setPreview] = useState(null); const [drag, setDrag] = useState(false); const [camera, setCamera] = useState(false);
  const [f, setF] = useState({ title: item?.title || "", description: item?.description || "", altText: item?.altText || "", categoryId: item?.category?.id || "", newCategory: "", visibility: item?.visibility || "private", published: item?.published ?? false, featured: item?.featured ?? false, publishFrom: item?.publishFrom || "", publishTo: item?.publishTo || "" });
  const [stage, setStage] = useState("idle"); const [pct, setPct] = useState(0); const [err, setErr] = useState("");
  const pick = useRef(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  useEffect(() => { if (!file || kindOf(file) === "document") { setPreview(null); return; } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  const choose = (list) => {
    const x = list?.[0]; if (!x) return; setErr("");
    const k = kindOf(x); if (!k) return setErr("Choose an image (JPEG, PNG, WebP, GIF), a video (MP4, WebM) or a PDF.");
    if ((k === "image" && x.size > 10 * MB) || (k === "document" && x.size > 15 * MB)) return setErr(`That ${k} is too large (limit ${k === "image" ? 10 : 15} MB).`);
    setFile(x); if (!f.title) setF((p) => ({ ...p, title: x.name.replace(/\.[^.]+$/, "") }));
  };

  const save = async () => {
    setErr("");
    if (f.title.trim().length < 2) return setErr("Enter a title.");
    if (!edit && !file) return setErr("Choose a file to upload.");
    if (f.publishFrom && f.publishTo && f.publishFrom > f.publishTo) return setErr("The end of the schedule must be after its start.");
    try {
      if (edit) {
        setStage("saving"); await api(`/staff/media/${item.id}`, { method: "PUT", body: { ...f, categoryId: f.categoryId, newCategory: f.newCategory || undefined } });
        if (file) { setStage("uploading"); const fd = new FormData(); fd.append("file", file); await uploadProgress(`/staff/media/${item.id}/replace`, fd, setPct); }
      } else {
        setStage("uploading"); const fd = new FormData();
        Object.entries(f).forEach(([k, v]) => { if (v !== "" && v != null) fd.append(k, String(v)); });
        fd.append("file", file);
        await uploadProgress("/staff/media", fd, (p) => { setPct(p); if (p === 100) setStage("processing"); });
      }
      setStage("saved"); onCategoriesChanged?.(); onSaved(); // only reached after the server confirmed the save
    } catch (e) { setStage("failed"); setErr(e.message); }
  };
  const busy = ["uploading", "processing", "saving"].includes(stage);
  const kind = file ? kindOf(file) : item?.type;
  const STATUS = { uploading: `Uploading… ${pct}%`, processing: "Processing…", saving: "Saving…", saved: "Saved", failed: "Failed" };

  return (
    <Modal open onClose={busy ? () => {} : onClose} title={edit ? "Edit media" : "Upload media"} wide>
      <div className="space-y-4">
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files); }} className={`rounded-xl border-2 border-dashed p-5 text-center transition ${drag ? "border-purple-500 bg-purple-50 dark:bg-purple-500/10" : "border-slate-300 dark:border-slate-700"}`}>
          {(preview || (edit && !file && item.type !== "document")) ? (
            <div className="mx-auto mb-3 max-h-48 overflow-hidden rounded-lg">{kind === "video" ? <video src={preview || assetUrl(item.url)} muted controls preload="metadata" className="mx-auto max-h-48" /> : <img src={preview || assetUrl(item.url)} alt="Preview" className="mx-auto max-h-48 object-contain" />}</div>
          ) : <div className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800">{kind === "document" ? <FileText /> : kind === "video" ? <Film /> : <UploadCloud />}</div>}
          <p className="text-sm font-medium">{file ? file.name : edit ? `${item.originalName} (current file)` : "Drag a file here"}</p>
          <p className="theme-muted mt-0.5 text-xs">Images (JPEG, PNG, WebP, GIF), videos (MP4, WebM) or PDF documents.</p>
          <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf" onChange={(e) => { choose(e.target.files); e.target.value = ""; }} className="sr-only" aria-label="Browse files" />
          <div className="mt-3 flex flex-wrap justify-center gap-2"><Button variant="outline" onClick={() => pick.current?.click()}><ImageIcon size={15} /> {edit ? "Replace file" : "Browse files"}</Button><Button variant="outline" onClick={() => setCamera(true)}><Camera size={15} /> Take photo</Button></div>
        </div>

        <Field label="Title" required><input value={f.title} onChange={set("title")} maxLength={190} className={inputCls()} /></Field>
        <div>
          <Field label="Description"><textarea rows={3} value={f.description} onChange={set("description")} className={inputCls()} /></Field>
          <EnhanceButton className="mt-2" text={f.description} context="media" onAccept={(t) => setF({ ...f, description: t })} />
        </div>
        <Field label="Alternative text (for screen readers)"><input value={f.altText} onChange={set("altText")} maxLength={250} placeholder="Describe the picture briefly" className={inputCls()} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category"><select value={f.categoryId} onChange={set("categoryId")} className={inputCls()}><option value="">No category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="…or create a new category"><input value={f.newCategory} onChange={set("newCategory")} maxLength={80} placeholder="e.g. Bariatric Surgery" className={inputCls()} /></Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Who can see it</legend>
          <div className="grid gap-2 sm:grid-cols-3">{VIS.map(([k, l, d]) => <label key={k} className={`cursor-pointer rounded-lg border p-3 text-sm transition ${f.visibility === k ? "border-purple-500 bg-purple-50 dark:bg-purple-500/10" : "border-slate-200 dark:border-slate-700"}`}><input type="radio" name="vis" value={k} checked={f.visibility === k} onChange={set("visibility")} className="sr-only" /><span className="block font-medium">{l}</span><span className="theme-muted block text-xs">{d}</span></label>)}</div>
        </fieldset>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.published} onChange={set("published")} className="size-4 accent-purple-600" />Published</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.featured} onChange={set("featured")} className="size-4 accent-purple-600" />Feature on the homepage slider</label>
        </div>
        {f.featured && f.visibility !== "public" && <Alert tone="amber">Only public items appear on the homepage slider. This item stays hidden from the public.</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Publish from (optional, Pakistan time)"><input type="datetime-local" value={f.publishFrom} onChange={set("publishFrom")} className={inputCls()} /></Field>
          <Field label="Hide after (optional)"><input type="datetime-local" value={f.publishTo} onChange={set("publishTo")} className={inputCls()} /></Field>
        </div>

        {stage !== "idle" && <div role="status" className="space-y-1.5"><p className={`text-sm font-medium ${stage === "failed" ? "text-red-600" : stage === "saved" ? "text-emerald-600" : ""}`}>{STATUS[stage]}</p>{(stage === "uploading" || stage === "processing") && <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full bg-purple-600 transition-all" style={{ width: `${pct}%` }} /></div>}</div>}
        <Alert>{err}</Alert>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} loading={busy}>{edit ? "Save changes" : "Upload and save"}</Button></div>
      </div>
      {camera && <CameraModal onClose={() => setCamera(false)} onCapture={(b) => { setCamera(false); choose([new File([b], `photo-${Date.now()}.jpg`, { type: "image/jpeg" })]); }} />}
    </Modal>
  );
}
