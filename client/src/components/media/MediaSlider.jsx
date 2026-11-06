import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { assetUrl } from "../../lib/api";

// Homepage slider: only live, public, featured media (the same records as the gallery). Slides move right to left.
export default function MediaSlider({ items }) {
  const [i, setI] = useState(0); const [playing, setPlaying] = useState(true); const [hover, setHover] = useState(false);
  const touch = useRef(null);
  const n = items.length;
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const go = useCallback((d) => setI((x) => (x + d + n) % n), [n]);
  useEffect(() => { if (!playing || hover || reduce || n < 2) return; const t = setInterval(() => go(1), 6000); return () => clearInterval(t); }, [playing, hover, reduce, n, go]);
  if (!n) return null;
  return (
    <div role="region" aria-roledescription="carousel" aria-label="Featured media" className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 shadow-xl dark:border-slate-800"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}
      onKeyDown={(e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (touch.current == null) return; const d = e.changedTouches[0].clientX - touch.current; if (Math.abs(d) > 40) go(d < 0 ? 1 : -1); touch.current = null; }}>
      <div className="flex transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${i * 100}%)` }}>
        {items.map((m, k) => (
          <Link key={m.id} to={`/gallery?item=${m.id}`} aria-hidden={k !== i} tabIndex={k === i ? 0 : -1} aria-label={`${k + 1} of ${n}: ${m.title}. Open in gallery`} className="relative block aspect-[16/9] w-full shrink-0 sm:aspect-[21/9]">
            {m.type === "video"
              ? <video src={assetUrl(m.url)} muted playsInline preload="metadata" className="size-full object-cover" aria-label={m.altText || m.title} />
              : <img src={assetUrl(m.url)} alt={m.altText || m.title} loading={k === 0 ? "eager" : "lazy"} className="size-full object-cover" />}
            <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" aria-hidden />
            {m.type === "video" && <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white"><Play size={13} fill="currentColor" /> Video · opens in gallery</span>}
            <span className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-8"><span className="block text-xl font-semibold sm:text-2xl">{m.title}</span>{m.description && <span className="mt-1 line-clamp-2 block max-w-2xl text-sm text-white/85">{m.description}</span>}{m.category && <span className="mt-2 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-xs">{m.category.name}</span>}</span>
          </Link>
        ))}
      </div>
      {n > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label="Previous slide" className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white hover:bg-black/65"><ChevronLeft /></button>
          <button type="button" onClick={() => go(1)} aria-label="Next slide" className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white hover:bg-black/65"><ChevronRight /></button>
          <div className="absolute bottom-3 right-4 flex items-center gap-3">
            <div className="flex gap-1.5" role="tablist" aria-label="Choose slide">{items.map((m, k) => <button key={m.id} role="tab" aria-selected={k === i} aria-label={`Slide ${k + 1}`} onClick={() => setI(k)} className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-white" : "w-2 bg-white/50"}`} />)}</div>
            <button type="button" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause slideshow" : "Play slideshow"} className="grid size-8 place-items-center rounded-full bg-black/45 text-white hover:bg-black/65">{playing ? <Pause size={14} /> : <Play size={14} />}</button>
          </div>
        </>
      )}
    </div>
  );
}
