import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RefreshCw } from "lucide-react";
import Modal from "../Modal";
import { Alert, Button } from "../ui";

const MESSAGES = {
  NotAllowedError: "Camera permission was denied. Allow camera access in your browser settings, or choose a photo from your gallery instead.",
  PermissionDeniedError: "Camera permission was denied. Allow camera access in your browser settings, or choose a photo from your gallery instead.",
  NotFoundError: "No camera was found on this device. Choose a photo from your gallery instead.",
  NotReadableError: "The camera is being used by another app. Close it and try again.",
};

// The camera is requested only when this dialog opens (after the user chose "Take photo") and is always stopped on close.
export default function CameraModal({ onCapture, onClose }) {
  const video = useRef(null); const stream = useRef(null);
  const [facing, setFacing] = useState("user"); const [err, setErr] = useState(""); const [ready, setReady] = useState(false);
  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);

  useEffect(() => {
    let cancelled = false;
    setReady(false); setErr("");
    if (!navigator.mediaDevices?.getUserMedia) { setErr("This browser or connection does not support the camera. Camera access needs HTTPS (or localhost). Choose a photo from your gallery instead."); return; }
    stop();
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      .then((s) => { if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; } stream.current = s; if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); } })
      .catch((e) => !cancelled && setErr(MESSAGES[e.name] || "The camera could not be started."));
    return () => { cancelled = true; stop(); };
  }, [facing, stop]);

  const snap = () => {
    const v = video.current; if (!v?.videoWidth) return;
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob((b) => { stop(); if (b) onCapture(b); }, "image/jpeg", 0.92);
  };
  const close = () => { stop(); onClose(); };

  return (
    <Modal open onClose={close} title="Take a photo">
      <div className="space-y-3">
        {err ? <Alert>{err}</Alert> : (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={video} playsInline muted onLoadedData={() => setReady(true)} aria-label="Camera preview" className={`aspect-[4/3] w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />
            {!ready && <p className="absolute inset-0 grid place-items-center text-sm text-white/80">Starting camera…</p>}
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="outline" onClick={close}>Cancel</Button>
          {!err && <div className="flex gap-2"><Button variant="outline" onClick={() => setFacing(facing === "user" ? "environment" : "user")} aria-label="Switch camera"><RefreshCw size={15} /> Switch</Button><Button onClick={snap} disabled={!ready}><Camera size={16} /> Capture</Button></div>}
        </div>
      </div>
    </Modal>
  );
}
