import { Router } from "express";
import { q, one } from "../db.js";
import { requireAuth } from "../auth.js";
import { ApiError, audit } from "../util.js";
import { deleteFileIfUnreferenced, filePath, receive, storeUpload, validSig } from "../services/files.js";
import { getUser, publicUser } from "../services/users.js";
import { isStaff, viewer } from "../services/viewer.js";
import { PUBLISHED_SQL } from "../services/media.js";

const r = Router();

async function canView(u, f) {
  if (f.owner_id === u.id || isStaff(u)) return true;
  if (f.purpose === "profile") return true;        
  // profile pictures are shown across the app to signed-in users
  if (f.purpose === "media" && u.role === "trainee") return !!(await one(`SELECT 1 AS x FROM media_items m WHERE m.file_id = ? AND m.visibility IN ('public','trainees') AND ${PUBLISHED_SQL}`, [f.id]));
  return false;
}

//read a stored file. Order of checks: signed link -> site branding -> published public media -> signed-in permission.
r.get("/files/:id", async (req, res) => {
  const f = await one(`SELECT f.*,
    EXISTS (
      SELECT 1 FROM media_items m
      WHERE m.file_id = f.id AND m.visibility = 'public' AND m.published = 1
        AND (m.publish_from IS NULL OR m.publish_from <= UTC_TIMESTAMP())
        AND (m.publish_to IS NULL OR m.publish_to >= UTC_TIMESTAMP())
    ) AS public_media
    FROM files f WHERE f.id = ?`, [req.params.id]);
  if (!f) throw new ApiError(404, "Not found.");
  const publicFile = f.purpose === "site" || !!f.public_media;
  let ok = validSig(f.id, req.query.exp, req.query.sig) || f.purpose === "site" || !!f.public_media;
  if (!ok) { const u = await viewer(req); ok = !!u && (await canView(u, f)); }
  if (!ok) throw new ApiError(404, "Not found.");
  const inline = /^(image|video)\//.test(f.mime) || f.mime === "application/pdf";
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", publicFile ? "public, max-age=60, stale-while-revalidate=30" : "private, max-age=300");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Disposition", `${inline && !req.query.download ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.original_name)}`);
  res.type(f.mime).sendFile(filePath(f.storage_name), (err) => { if (err && !res.headersSent) res.status(404).json({ message: "Not found." }); });
});

// ---- own profile picture (every role). The user id always comes from the token, never from the request. ----
r.post("/me/photo", requireAuth(), receive("file"), async (req, res) => {
  const f = await storeUpload(req.file, { ownerId: req.user.id, purpose: "profile", allow: ["image"], maxBytes: 5 * 1024 * 1024 });
  const old = (await one("SELECT photo_file_id FROM users WHERE id = ?", [req.user.id]))?.photo_file_id;
  await q("UPDATE users SET photo_file_id = ? WHERE id = ?", [f.id, req.user.id]);
  await deleteFileIfUnreferenced(old);
  await audit(req.user.id, "photo.update", "user", req.user.id, { file: f.id });
  res.json(publicUser(await getUser(req.user.id)));
});
r.delete("/me/photo", requireAuth(), async (req, res) => {
  const old = (await one("SELECT photo_file_id FROM users WHERE id = ?", [req.user.id]))?.photo_file_id;
  await q("UPDATE users SET photo_file_id = NULL WHERE id = ?", [req.user.id]);
  await deleteFileIfUnreferenced(old);
  await audit(req.user.id, "photo.delete", "user", req.user.id, {});
  res.json(publicUser(await getUser(req.user.id)));
});

export default r;
