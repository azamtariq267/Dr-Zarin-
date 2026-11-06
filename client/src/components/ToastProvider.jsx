import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleX, X } from "lucide-react";

const EVENT = "zarincare:api-message";
let nextId = 0;

export const showToast = (toast) => window.dispatchEvent(new CustomEvent(EVENT, { detail: toast }));

export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((id) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);

  useEffect(() => {
    const receive = (event) => {
      const toast = { ...event.detail, id: ++nextId };
      setToasts((current) => [...current.slice(-2), toast]);
      window.setTimeout(() => dismiss(toast.id), 5000);
    };
    window.addEventListener(EVENT, receive);
    return () => window.removeEventListener(EVENT, receive);
  }, [dismiss]);

  return (
    <>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite" aria-relevant="additions">
        {toasts.map((toast) => {
          const error = toast.type === "error";
          const Icon = error ? CircleX : CheckCircle2;
          return (
            <div key={toast.id} role={error ? "alert" : "status"} className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg anim-pop ${error ? "border-red-200 bg-white text-red-800 dark:border-red-900 dark:bg-slate-900 dark:text-red-300" : "border-emerald-200 bg-white text-emerald-800 dark:border-emerald-900 dark:bg-slate-900 dark:text-emerald-300"}`}>
              <Icon size={19} className="mt-0.5 shrink-0" />
              <p className="flex-1 text-sm font-medium">{toast.message}</p>
              <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss message" className="rounded p-0.5 opacity-70 hover:opacity-100"><X size={16} /></button>
            </div>
          );
        })}
      </div>
    </>
  );
}
