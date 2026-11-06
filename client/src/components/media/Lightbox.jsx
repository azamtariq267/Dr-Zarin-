import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { assetUrl } from "../../lib/api";

const VIS = { public: "Public", trainees: "Registered trainees", private: "Private" };

// Viewer for one exact media item. Images and videos; Escape closes, arrow keys move; videos never autoplay.
export default function Lightbox({ item, onClose, onPrev, onNext }) {
  const box = useRef(null);
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden"; box.current?.focus();
    const key = (e) => { if (e.key === "Escape") onClose(); else if (e.key === "ArrowLeft" && onPrev) onPrev(); else if (e.key === "ArrowRight" && onNext) onNext(); };
    document.addEventListener("keydown", key);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", key); };
  }, [onClose, onPrev, onNext]);
  const url = assetUrl(item.url);
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-slate-950/90 backdrop-blur-sm" onMouseDown={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={item.title} onMouseDown={(e) => e.stopPropagation()} className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-4 p-4 outline-none sm:p-6">
        <div className="flex items-start justify-between gap-4 text-white">
          <div className="min-w-0"><h2 className="text-lg font-semibold sm:text-xl">{item.title}</h2><p className="mt-0.5 text-xs text-white/70">{item.category?.name || "Uncategorised"} · {item.type === "video" ? "Video" : "Image"} · {VIS[item.visibility]}</p></div>
          <button type="button" onClick={onClose} aria-label="Close viewer" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"><X size={20} /></button>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          {onPrev && <button type="button" onClick={onPrev} aria-label="Previous item" className="absolute left-0 z-10 grid size-11 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70 sm:-left-2"><ChevronLeft /></button>}
          {item.type === "video"
            ? <video key={item.id} src={url} controls preload="metadata" playsInline className="max-h-full max-w-full rounded-lg bg-black"><track kind="captions" /></video>
            : <img key={item.id} src={url} alt={item.altText || item.title} className="max-h-full max-w-full rounded-lg object-contain" />}
          {onNext && <button type="button" onClick={onNext} aria-label="Next item" className="absolute right-0 z-10 grid size-11 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70 sm:-right-2"><ChevronRight /></button>}
        </div>
        {item.description && <p className="max-h-28 overflow-y-auto text-sm leading-6 text-white/85">{item.description}</p>}
      </div>
    </div>
  );
}
