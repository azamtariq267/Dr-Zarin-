import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { api } from "../lib/api";

// Older notifications have no `link`; infer a sensible destination from the text.
const targetFor = (n, role) => {
  if (n.link) return n.link;
  const base = role === "doctor" ? "/doctor" : role === "trainee" ? "/trainee" : "/patient";
  if (/payment|invoice|INV-/i.test(n.text)) return `${base}/payments`;
  return `${base}/appointments`;
};
const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  return m < 1 ? "Just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
};

export default function NotificationBell({ role }) {
  const [notes, setNotes] = useState([]);
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();
  const unread = notes.filter((n) => !n.read).length;

  useEffect(() => { api("/notifications").then(setNotes).catch(() => {}); }, []);

  const close = useCallback(() => setOpen(false), []);
  // Outside click / tap and Escape close the popup
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) close(); };
    const esc = (e) => e.key === "Escape" && close();
    document.addEventListener("mousedown", away);
    document.addEventListener("touchstart", away, { passive: true });
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("touchstart", away); document.removeEventListener("keydown", esc); };
  }, [open, close]);

  const toggle = () => {
    if (!open && unread) api("/notifications/read", { method: "POST" }).catch(() => {});
    if (open) setNotes((n) => n.map((x) => ({ ...x, read: true }))); // clear the badge once the popup is dismissed
    setOpen(!open);
  };
  const go = (n) => { setNotes((l) => l.map((x) => ({ ...x, read: true }))); close(); navigate(targetFor(n, role)); };
  const all = () => { close(); navigate(`${role === "doctor" ? "/doctor" : role === "trainee" ? "/trainee" : "/patient"}/notifications`); };

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={toggle} aria-haspopup="true" aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative grid size-10 place-items-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800">
        <Bell size={19} />
        {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div role="menu" className="anim-pop absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold dark:border-slate-800">Notifications</div>
          <div className="max-h-80 overflow-y-auto p-1.5">
            {notes.length === 0 ? <p className="theme-muted p-6 text-center text-sm">No notifications yet.</p> : notes.slice(0, 6).map((n) => (
              <button key={n.id} type="button" role="menuitem" onClick={() => go(n)} className="flex w-full items-start gap-3 rounded-lg p-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-purple-600"}`} />
                <span className="min-w-0"><span className={`block ${n.read ? "" : "font-medium"}`}>{n.text}</span><span className="theme-muted block text-xs">{ago(n.createdAt)}</span></span>
              </button>
            ))}
          </div>
          <button type="button" onClick={all} className="w-full border-t border-slate-100 px-4 py-2.5 text-center text-sm font-medium text-purple-700 hover:bg-slate-50 dark:border-slate-800 dark:text-purple-300 dark:hover:bg-slate-800">View all notifications</button>
        </div>
      )}
    </div>
  );
}
