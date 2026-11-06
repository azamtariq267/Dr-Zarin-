import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ImageOff, Play, Search } from "lucide-react";
import PulseDivider from "../../../components/PulseDivider";
import Lightbox from "../../components/media/Lightbox";
import { Alert, Button, inputCls } from "../../components/ui";
import { api, assetUrl } from "../../lib/api";

// Gallery = the same media records as the homepage slider. ?item=<id> opens that exact item in the viewer.
export default function Gallery() {
  const [params, setParams] = useSearchParams();
  const [cats, setCats] = useState([]); const [cat, setCat] = useState(""); const [type, setType] = useState(""); const [q, setQ] = useState(""); const [term, setTerm] = useState("");
  const [data, setData] = useState({ items: [], total: 0, pages: 1, page: 1 }); const [loading, setLoading] = useState(true); const [err, setErr] = useState(""); const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null); const [missing, setMissing] = useState(false);
  const itemId = params.get("item");

  useEffect(() => { api("/gallery/categories").then(setCats).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(() => { setTerm(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let live = true; setLoading(true); setErr("");
    const qs = new URLSearchParams({ page, limit: 24, ...(cat && { cat }), ...(type && { type }), ...(term && { q: term }) });
    api(`/gallery?${qs}`).then((d) => { if (live) setData((prev) => ({ ...d, items: page > 1 ? [...prev.items, ...d.items] : d.items })); }).catch((e) => live && setErr(e.message)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [cat, type, term, page]);

  // Open the exact selected item, even if it is not on the loaded page.
  useEffect(() => {
    if (!itemId) { setOpen(null); setMissing(false); return; }
    const inList = data.items.find((m) => m.id === itemId);
    if (inList) { setOpen(inList); setMissing(false); return; }
    let live = true; api(`/gallery/${itemId}`).then((m) => { if (live) { setOpen(m); setMissing(false); } }).catch(() => live && setMissing(true));
    return () => { live = false; };
  }, [itemId, data.items]);

  const show = (m) => setParams({ item: m.id });
  const close = useCallback(() => setParams({}, { replace: true }), [setParams]);
  const idx = open ? data.items.findIndex((m) => m.id === open.id) : -1;
  const step = (d) => { const m = data.items[idx + d]; if (m) setParams({ item: m.id }, { replace: true }); };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-32 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center"><PulseDivider label="Gallery" /><h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">Gallery</h1><p className="theme-muted mt-4">Photographs and videos published by Prof. Dr. Muhammad Zarin. Some videos show surgical content intended for education.</p></div>
      <div className="mt-10 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {[{ id: "", name: "All" }, ...cats].map((c) => <button key={c.id || "all"} onClick={() => { setCat(c.id); setPage(1); }} aria-pressed={cat === c.id} className={`rounded-full px-4 py-2 text-sm font-medium transition ${cat === c.id ? "bg-purple-600 text-white" : "border border-slate-300 text-slate-700 hover:border-purple-400 dark:border-slate-700 dark:text-slate-200"}`}>{c.name}</button>)}
        </div>
        <div className="flex gap-2">
          <div className="relative"><Search size={15} aria-hidden className="absolute left-3 top-3.5 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search gallery" className={`${inputCls()} !pl-9 sm:w-56`} /></div>
          <select aria-label="Filter by type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className={`${inputCls()} !w-auto`}><option value="">Images and videos</option><option value="image">Images</option><option value="video">Videos</option></select>
        </div>
      </div>
      {err && <div className="mt-6"><Alert>{err}</Alert></div>}
      {missing && <div className="mt-6"><Alert tone="amber">That item is not available. It may have been unpublished.</Alert></div>}
      {!loading && data.items.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-dashed border-slate-300 p-14 text-center dark:border-slate-700"><ImageOff className="mx-auto text-slate-400" size={32} /><p className="mt-3 font-medium">{term || cat || type ? "Nothing matches these filters." : "No media has been published yet."}</p><p className="theme-muted mt-1 text-sm">{term || cat || type ? "Try another category or search." : "Photos and videos will appear here once they are published."}</p></div>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.items.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => show(m)} className="group relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-left dark:border-slate-800 dark:bg-slate-900">
                {m.type === "video" ? <video src={assetUrl(m.url)} muted playsInline preload="metadata" aria-hidden className="size-full object-cover transition duration-500 group-hover:scale-105" /> : <img src={assetUrl(m.url)} alt={m.altText || m.title} loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />}
                <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-90" aria-hidden />
                {m.type === "video" && <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white"><Play size={12} fill="currentColor" /> Video</span>}
                <span className="absolute inset-x-0 bottom-0 p-4 text-white"><span className="block font-semibold">{m.title}</span>{m.category && <span className="text-xs text-white/75">{m.category.name}</span>}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {loading && <p className="theme-muted mt-8 text-center text-sm">Loading…</p>}
      {!loading && data.page < data.pages && <div className="mt-8 text-center"><Button variant="outline" onClick={() => setPage(page + 1)}>Load more</Button></div>}
      {open && <Lightbox item={open} onClose={close} onPrev={idx > 0 ? () => step(-1) : null} onNext={idx >= 0 && idx < data.items.length - 1 ? () => step(1) : null} />}
    </div>
  );
}
