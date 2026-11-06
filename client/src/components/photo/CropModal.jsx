import { useEffect, useRef, useState } from "react";
import Modal from "../Modal";
import { Alert, Button } from "../ui";

const VIEW = 300, OUT = 512;

// Square crop with zoom and drag. The result is a 512x512 JPEG, which keeps uploads small.
export default function CropModal({ file, onCancel, onConfirm, busy, error }) {
  const [img, setImg] = useState(null); const [zoom, setZoom] = useState(1); const [pos, setPos] = useState({ x: 0, y: 0 }); const [bad, setBad] = useState("");
  const drag = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(file); const i = new Image();
    i.onload = () => { setImg(i); setZoom(1); setPos({ x: 0, y: 0 }); }; i.onerror = () => setBad("That file could not be read as an image. Try a JPEG, PNG or WebP photo.");
    i.src = url; return () => URL.revokeObjectURL(url);
  }, [file]);
  const base = img ? VIEW / Math.min(img.width, img.height) : 1; const scale = base * zoom;
  const clamp = (p, z = zoom) => { const s = base * z; const mx = Math.max(0, (img.width * s - VIEW) / 2), my = Math.max(0, (img.height * s - VIEW) / 2); return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) }; };
  const down = (e) => { drag.current = { x: e.clientX, y: e.clientY, p: pos }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { if (drag.current && img) setPos(clamp({ x: drag.current.p.x + e.clientX - drag.current.x, y: drag.current.p.y + e.clientY - drag.current.y })); };
  const key = (e) => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (d && img) { e.preventDefault(); setPos(clamp({ x: pos.x + d[0], y: pos.y + d[1] })); } };
  const confirm = () => {
    const c = document.createElement("canvas"); c.width = c.height = OUT; const ctx = c.getContext("2d");
    const k = OUT / VIEW, w = img.width * scale * k, h = img.height * scale * k;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, OUT, OUT); ctx.drawImage(img, (OUT - w) / 2 + pos.x * k, (OUT - h) / 2 + pos.y * k, w, h);
    c.toBlob((b) => b && onConfirm(b), "image/jpeg", 0.9);
  };
  return (
    <Modal open onClose={busy ? () => {} : onCancel} title="Preview and crop">
      <div className="space-y-4">
        {bad ? <Alert>{bad}</Alert> : (
          <>
            <div tabIndex={0} role="img" aria-label="Crop area. Drag or use arrow keys to move the picture." onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)} onKeyDown={key} style={{ width: VIEW, height: VIEW, touchAction: "none" }} className="relative mx-auto cursor-grab select-none overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-800">
              {img && <img src={img.src} alt="" draggable={false} style={{ width: img.width * scale, height: img.height * scale, left: VIEW / 2 - (img.width * scale) / 2 + pos.x, top: VIEW / 2 - (img.height * scale) / 2 + pos.y }} className="pointer-events-none absolute max-w-none" />}
              <div aria-hidden className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(15,23,42,.55)]" />
            </div>
            <label className="mx-auto block max-w-[300px] text-sm font-medium">Zoom<input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => { const z = Number(e.target.value); setZoom(z); setPos((p) => (img ? clamp(p, z) : p)); }} className="mt-1 w-full accent-purple-600" /></label>
          </>
        )}
        <Alert>{error}</Alert>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button><Button onClick={confirm} loading={busy} disabled={!img || !!bad}>Save picture</Button></div>
      </div>
    </Modal>
  );
}
