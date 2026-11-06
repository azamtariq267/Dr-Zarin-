import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, FileText, FolderCog, Pencil, Plus, Star, Trash2, UploadCloud } from "lucide-react";
import { Alert, Badge, Button, Card, Empty, PageHeader, Spinner, inputCls } from "../../components/ui";
import ConfirmDialog from "../../components/ConfirmDialog";
import Modal from "../../components/Modal";
import Lightbox from "../../components/media/Lightbox";
import MediaForm from "../../components/media/MediaForm";
import { api, assetUrl } from "../../lib/api";

function Categories({ onClose, onChanged }) {
  const [cats, setCats] = useState(null); const [name, setName] = useState(""); const [edit, setEdit] = useState(null); const [err, setErr] = useState(""); const [del, setDel] = useState(null);
  const load = useCallback(() => api("/staff/media/categories").then(setCats), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn) => { setErr(""); try { await fn(); await load(); onChanged(); } catch (e) { setErr(e.message); } };
  return (
    <Modal open onClose={onClose} title="Media categories">
      <div className="space-y-4">
        <form onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/staff/media/categories", { method: "POST", body: { name } }); setName(""); }); }} className="flex gap-2"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" aria-label="New category name" className={inputCls()} /><Button type="submit" disabled={name.trim().length < 2}><Plus size={15} /> Add</Button></form>
        <Alert>{err}</Alert>
        {cats === null ? <Spinner /> : cats.length === 0 ? <Empty>No categories yet.</Empty> : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">{cats.map((c) => (
            <li key={c.id} className="flex items-center gap-2 px-3 py-2.5">
              {edit?.id === c.id ? <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/staff/media/categories/${c.id}`, { method: "PUT", body: { name: edit.name } }); setEdit(null); }); }}><input autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="Category name" className={inputCls()} /><Button type="submit">Save</Button><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button></form>
                : <><span className="flex-1 text-sm font-medium">{c.name} <span className="theme-muted text-xs font-normal">({c.count})</span></span><Button variant="ghost" aria-label={`Rename ${c.name}`} onClick={() => setEdit({ id: c.id, name: c.name })}><Pencil size={15} /></Button><Button variant="ghost" aria-label={`Delete ${c.name}`} className="text-red-600" onClick={() => setDel(c)}><Trash2 size={15} /></Button></>}
            </li>))}</ul>)}
        <p className="theme-muted text-xs">Deleting a category keeps its media; the items become uncategorised.</p>
      </div>
      <ConfirmDialog open={!!del} title="Delete this category?" message={del ? `“${del.name}” will be removed. Its ${del.count} item(s) stay in the library without a category.` : ""} onConfirm={() => run(async () => { await api(`/staff/media/categories/${del.id}`, { method: "DELETE" }); setDel(null); })} onCancel={() => setDel(null)} />
    </Modal>
  );
}

function Thumb({ m }) {
  if (m.type === "document") return <div className="grid size-full place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800"><FileText size={36} /></div>;
  return m.type === "video" ? <video src={assetUrl(m.url)} muted preload="metadata" aria-hidden className="size-full object-cover" /> : <img src={assetUrl(m.url)} alt="" loading="lazy" className="size-full object-cover" />;
}

export default function MediaLibrary() {
  const [items, setItems] = useState(null); const [cats, setCats] = useState([]); const [error, setError] = useState(""); const [msg, setMsg] = useState("");
  const [fl, setFl] = useState({ q: "", cat: "", type: "", status: "", visibility: "", sort: "order" });
  const [form, setForm] = useState(null); const [showCats, setShowCats] = useState(false); const [view, setView] = useState(null); const [del, setDel] = useState(null); const [busy, setBusy] = useState(false);
  const loadCats = useCallback(() => api("/staff/media/categories").then(setCats).catch(() => {}), []);
  const load = useCallback(() => { const qs = new URLSearchParams(Object.entries(fl).filter(([, v]) => v)); return api(`/staff/media?${qs}`).then(setItems).catch((e) => setError(e.message)); }, [fl]);
  useEffect(() => { const t = setTimeout(load, fl.q ? 250 : 0); return () => clearTimeout(t); }, [load, fl.q]);
  useEffect(() => { loadCats(); }, [loadCats]);
  const reorderable = fl.sort === "order" && !fl.q && !fl.cat && !fl.type && !fl.status && !fl.visibility;
  const move = async (i, d) => { const ids = items.map((m) => m.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; try { await api("/staff/media/order", { method: "PUT", body: { ids } }); load(); } catch (e) { setError(e.message); } };
  const remove = async () => { setBusy(true); try { await api(`/staff/media/${del.id}`, { method: "DELETE" }); setDel(null); setMsg("Media deleted."); load(); loadCats(); } catch (e) { setError(e.message); setDel(null); } finally { setBusy(false); } };
  const quick = async (m, patch, text) => { try { await api(`/staff/media/${m.id}`, { method: "PUT", body: patch }); setMsg(text); load(); } catch (e) { setError(e.message); } };
  const set = (k) => (e) => setFl({ ...fl, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Media library" subtitle="One library feeds the homepage slider and the public gallery." action={<div className="flex gap-2"><Button variant="outline" onClick={() => setShowCats(true)}><FolderCog size={16} /> Categories</Button><Button onClick={() => { setMsg(""); setForm({}); }}><UploadCloud size={16} /> Upload media</Button></div>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <input value={fl.q} onChange={set("q")} placeholder="Search title or description" aria-label="Search" className={`${inputCls()} lg:col-span-2`} />
        <select value={fl.cat} onChange={set("cat")} aria-label="Category" className={inputCls()}><option value="">All categories</option><option value="none">Uncategorised</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={fl.type} onChange={set("type")} aria-label="Type" className={inputCls()}><option value="">All types</option><option value="image">Images</option><option value="video">Videos</option><option value="document">Documents</option></select>
        <select value={fl.status} onChange={set("status")} aria-label="Status" className={inputCls()}><option value="">Any status</option><option value="published">Published</option><option value="draft">Draft</option></select>
        <select value={fl.sort} onChange={set("sort")} aria-label="Sort" className={inputCls()}><option value="order">Manual order</option><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="title">Title A-Z</option></select>
      </div>
      <div className="mb-4 space-y-2"><Alert>{error}</Alert><Alert tone="green">{msg}</Alert></div>
      {items === null ? <Spinner /> : items.length === 0 ? <Card><Empty>{Object.values(fl).some((v) => v && v !== "order") ? "Nothing matches these filters." : "No media yet. Upload the first photo or video."}</Empty></Card> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {items.map((m, i) => (
            <li key={m.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
              <button type="button" onClick={() => m.type === "document" ? window.open(assetUrl(m.url), "_blank", "noopener") : setView(m)} aria-label={`Preview ${m.title}`} className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800"><Thumb m={m} /></button>
              <div className="flex flex-1 flex-col gap-2 p-3">
                <div><p className="line-clamp-1 font-medium">{m.title}</p><p className="theme-muted text-xs">{m.category?.name || "Uncategorised"} · {m.type}</p></div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={m.visibility === "public" ? "green" : m.visibility === "trainees" ? "purple" : "gray"}>{m.visibility}</Badge>
                  <Badge tone={m.live ? "green" : m.published ? "amber" : "gray"}>{m.live ? "Live" : m.published ? "Scheduled" : "Draft"}</Badge>
                  {m.featured && <Badge tone="blue"><span className="inline-flex items-center gap-1"><Star size={10} />Featured</span></Badge>}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
                  <Button variant="outline" onClick={() => setForm(m)}><Pencil size={14} /> Edit</Button>
                  <Button variant="ghost" onClick={() => quick(m, { published: !m.published }, m.published ? "Unpublished." : "Published.")}>{m.published ? "Unpublish" : "Publish"}</Button>
                  <Button variant="ghost" aria-label={m.featured ? "Remove from slider" : "Feature on slider"} aria-pressed={m.featured} onClick={() => quick(m, { featured: !m.featured }, m.featured ? "Removed from the slider." : "Featured.")}><Star size={15} fill={m.featured ? "currentColor" : "none"} /></Button>
                  {reorderable && <><Button variant="ghost" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></Button><Button variant="ghost" aria-label="Move later" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></Button></>}
                  <Button variant="ghost" aria-label={`Delete ${m.title}`} className="ml-auto text-red-600" onClick={() => setDel(m)}><Trash2 size={15} /></Button>
                </div>
              </div>
            </li>))}
        </ul>)}
      {form && <MediaForm item={form.id ? form : null} categories={cats} onClose={() => setForm(null)} onCategoriesChanged={loadCats} onSaved={() => { setMsg(form.id ? "Media updated." : "Media uploaded and saved."); setForm(null); load(); }} />}
      {showCats && <Categories onClose={() => setShowCats(false)} onChanged={() => { loadCats(); load(); }} />}
      {view && <Lightbox item={view} onClose={() => setView(null)} />}
      <ConfirmDialog open={!!del} title="Delete this media?" message={del ? `“${del.title}” is removed from the library, the gallery and the slider, and its file is deleted.` : ""} busy={busy} onConfirm={remove} onCancel={() => setDel(null)} />
    </>
  );
}
