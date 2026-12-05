import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { LiveKitRoom, RoomAudioRenderer, VideoConference } from "@livekit/components-react";
import "@livekit/components-styles";
import { api } from "../../lib/api";
import { Alert, Spinner, btn } from "../../components/ui";

export default function LiveSession() {
  const { id } = useParams();
  const [room, setRoom] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api(`/sessions/${encodeURIComponent(id)}/livekit-token`, { method: "POST", signal: controller.signal, notify: false })
      .then(setRoom)
      .catch((e) => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [id]);

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-6">
      <header className="mx-auto mb-4 flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-purple-300">Live session</p><h1 className="mt-1 text-xl font-semibold">{room?.title || "Joining session…"}</h1></div>
        <Link to="/live" className={btn("outline")}>Back to sessions</Link>
      </header>
      {error ? <div className="mx-auto max-w-3xl"><Alert>{error}</Alert><p className="mt-3 text-sm text-slate-300">Allow camera and microphone access when prompted. A secure HTTPS connection is required.</p></div>
        : !room ? <div className="mx-auto flex min-h-64 max-w-7xl items-center justify-center"><Spinner /></div>
          : <div className="mx-auto h-[calc(100vh-8rem)] min-h-[32rem] max-w-7xl overflow-hidden rounded-xl border border-slate-700" data-lk-theme="default">
            <LiveKitRoom serverUrl={room.serverUrl} token={room.token} connect audio video data-lk-theme="default" onError={(e) => setError(e.message)}>
              <VideoConference />
              <RoomAudioRenderer />
            </LiveKitRoom>
          </div>}
    </main>
  );
}
