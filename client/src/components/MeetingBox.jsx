import { useState } from "react";
import { Check, Copy, Share2, Video } from "lucide-react";
import { btn } from "./ui";

// Join / share panel for patients and trainees. Only the join link is ever shown here, never the host link.
export default function MeetingBox({ meeting, title, when }) {
  const [msg, setMsg] = useState("");
  if (!meeting?.joinUrl) return null;
  const text = `${title}\n${when}\nJoin the video meeting: ${meeting.joinUrl}${meeting.passcode ? `\nPasscode: ${meeting.passcode}` : ""}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title, text });
      else { await navigator.clipboard.writeText(text); setMsg("Invitation copied"); setTimeout(() => setMsg(""), 2500); }
    } catch { /* share cancelled */ }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(text); setMsg("Invitation copied"); } catch { setMsg("Copy failed"); } setTimeout(() => setMsg(""), 2500); };
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-500/30 dark:bg-sky-500/10">
      <p className="flex items-center gap-2 text-sm font-semibold text-sky-900 dark:text-sky-100"><Video size={16} aria-hidden /> {meeting.provider === "zoom" ? "Zoom video meeting" : "Video meeting"}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a href={meeting.joinUrl} target="_blank" rel="noopener noreferrer" className={btn("primary")}><Video size={16} /> Join meeting</a>
        <button type="button" onClick={copy} className={btn("outline")}><Copy size={15} /> Copy invitation</button>
        <button type="button" onClick={share} className={btn("outline")}><Share2 size={15} /> Share</button>
        {msg && <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"><Check size={13} />{msg}</span>}
      </div>
      {meeting.passcode && <p className="mt-2 text-xs text-sky-900/80 dark:text-sky-100/80">Passcode: <b>{meeting.passcode}</b></p>}
      <p className="mt-2 text-xs text-sky-900/70 dark:text-sky-100/70">You can share your screen or reports from inside the meeting. Join a few minutes early; the doctor admits you from the waiting room.</p>
    </div>
  );
}
