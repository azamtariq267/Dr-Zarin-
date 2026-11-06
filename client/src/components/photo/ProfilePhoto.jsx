import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import Avatar from "../Avatar";
import ConfirmDialog from "../ConfirmDialog";
import CameraModal from "./CameraModal";
import CropModal from "./CropModal";
import { Alert, Button, Card } from "../ui";
import { useAuth } from "../../context/AuthContext";
import { api, upload } from "../../lib/api";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// Profile picture controls for every role: choose from gallery, take photo, update (replace) and delete.
export default function ProfilePhoto() {
  const { user, setUser } = useAuth();
  const pick = useRef(null);
  const [src, setSrc] = useState(null); const [camera, setCamera] = useState(false); const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState(""); const [del, setDel] = useState(false);

  const choose = (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; setErr(""); setMsg("");
    if (!f) return;
    if (!TYPES.includes(f.type)) return setErr("Choose a JPEG, PNG or WebP image.");
    if (f.size > 12 * 1024 * 1024) return setErr("That image is larger than 12 MB. Choose a smaller photo.");
    setSrc(f);
  };
  const save = async (blob) => {
    setBusy(true); setErr("");
    try { const fd = new FormData(); fd.append("file", blob, "profile.jpg"); setUser(await upload("/me/photo", fd)); setSrc(null); setMsg("Profile picture saved."); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { setUser(await api("/me/photo", { method: "DELETE" })); setMsg("Profile picture removed."); setDel(false); } catch (e) { setErr(e.message); setDel(false); } finally { setBusy(false); }
  };

  return (
    <Card className="mb-6">
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <Avatar src={user.photoUrl} name={user.name} size={96} />
        <div className="text-center sm:text-left">
          <h2 className="font-semibold">Profile picture</h2>
          <p className="theme-muted text-sm">JPEG, PNG or WebP. You can crop it before saving.</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
            <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="sr-only" aria-label="Choose a picture from your gallery" />
            <Button variant="outline" onClick={() => pick.current?.click()}><ImagePlus size={16} /> {user.photoUrl ? "Update from gallery" : "Choose from gallery"}</Button>
            <Button variant="outline" onClick={() => { setErr(""); setMsg(""); setCamera(true); }}><Camera size={16} /> Take photo</Button>
            {user.photoUrl && <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => setDel(true)}><Trash2 size={16} /> Delete picture</Button>}
          </div>
        </div>
      </div>
      <div className="mt-3"><Alert>{err}</Alert><Alert tone="green">{msg}</Alert></div>
      {camera && <CameraModal onClose={() => setCamera(false)} onCapture={(b) => { setCamera(false); setSrc(b); }} />}
      {src && <CropModal file={src} busy={busy} error={err} onCancel={() => { setSrc(null); setErr(""); }} onConfirm={save} />}
      <ConfirmDialog open={del} title="Delete your profile picture?" message="Your picture will be removed and your initials will be shown instead." busy={busy} onConfirm={remove} onCancel={() => setDel(false)} />
    </Card>
  );
}
