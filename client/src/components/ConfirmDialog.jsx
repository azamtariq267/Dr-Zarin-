import { useEffect, useRef } from "react";
import { Button } from "./ui";

// Accessible confirm modal: Escape / backdrop click cancel, focus moves to the dialog.
export default function ConfirmDialog({ open, title, message, confirmLabel = "Delete", variant = "danger", busy = false, onConfirm, onCancel }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    const onKey = (e) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={onCancel}>
      <div ref={ref} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg" onMouseDown={(e) => e.stopPropagation()} className="anim-pop w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl outline-none dark:border-slate-700 dark:bg-slate-900">
        <h2 id="confirm-title" className="text-lg font-semibold">{title}</h2>
        <p id="confirm-msg" className="theme-muted mt-2 text-sm">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button variant={variant} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}
