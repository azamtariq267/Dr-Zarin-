import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { q, one } from "../db.js";
import { ApiError, SECRET, uid } from "../util.js";

// Private file storage. Files live OUTSIDE any public folder and are served only through GET /api/files/:id,
// which checks ownership/visibility or a short-lived signed link. MySQL stores metadata only.
const here = path.dirname(fileURLToPath(import.meta.url));
export const STORAGE_DIR = process.env.STORAGE_DIR || path.join(here, "..", "storage");
const TMP_DIR = path.join(STORAGE_DIR, "tmp");
fs.mkdirSync(TMP_DIR, { recursive: true });
const MB = 1024 * 1024;
export const MAX_UPLOAD = Number(process.env.MAX_UPLOAD_MB || 200) * MB;
export const LIMITS = { image: 10 * MB, video: MAX_UPLOAD, document: 15 * MB };

// Content sniffing: the file's real bytes decide its type; the client's name and MIME type are ignored.
const startsWith = (b, sig, off = 0) => sig.every((v, i) => b[off + i] === v);
export function sniff(b) {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg", kind: "image" };
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", ext: "png", kind: "image" };
  if (startsWith(b, [0x47, 0x49, 0x46, 0x38]) && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return { mime: "image/gif", ext: "gif", kind: "image" };
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return { mime: "image/webp", ext: "webp", kind: "image" };
  if (startsWith(b, [0x66, 0x74, 0x79, 0x70], 4)) return { mime: "video/mp4", ext: "mp4", kind: "video" };
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return { mime: "video/webm", ext: "webm", kind: "video" };
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46])) return { mime: "application/pdf", ext: "pdf", kind: "document" };
  return null;
}

export const upload = multer({ dest: TMP_DIR, limits: { fileSize: MAX_UPLOAD, files: 1, fields: 20 } });
// Run multer inside a route and turn its errors into friendly ApiErrors.
export const receive = (field = "file") => (req, res, next) => upload.single(field)(req, res, (err) => {
  // Whatever happens next (rejection, validation error, abort), a temp file that was never moved into storage is removed.
  res.on("close", () => { if (req.file) fs.rm(req.file.path, { force: true }, () => {}); });
  if (!err) return next();
  if (err.code === "LIMIT_FILE_SIZE") return next(new ApiError(413, `That file is too large (limit ${Math.round(MAX_UPLOAD / MB)} MB).`));
  next(new ApiError(400, "The upload could not be read."));
});
const discard = (f) => f && fs.rm(f.path, { force: true }, () => {});

// Validate an uploaded temp file and move it into private storage. Returns the files row.
export async function storeUpload(file, { ownerId, purpose, allow = ["image"], maxBytes }) {
  if (!file) throw new ApiError(400, "Choose a file to upload.");
  try {
    const fd = fs.openSync(file.path, "r"); const head = Buffer.alloc(16); fs.readSync(fd, head, 0, 16, 0); fs.closeSync(fd);
    const t = sniff(head);
    if (!t || !allow.includes(t.kind)) throw new ApiError(400, `That file type is not allowed. Allowed: ${allow.map((k) => ({ image: "images (JPEG, PNG, WebP, GIF)", video: "videos (MP4, WebM)", document: "PDF documents" })[k]).join(", ")}.`);
    const cap = Math.min(maxBytes || Infinity, LIMITS[t.kind]);
    if (file.size > cap) throw new ApiError(413, `That ${t.kind} is too large (limit ${Math.round(cap / MB)} MB).`);
    const sha = await new Promise((res, rej) => { const h = crypto.createHash("sha256"); fs.createReadStream(file.path).on("data", (d) => h.update(d)).on("end", () => res(h.digest("hex"))).on("error", rej); });
    const id = uid("f_"), storageName = `${crypto.randomBytes(16).toString("hex")}.${t.ext}`;
    fs.renameSync(file.path, path.join(STORAGE_DIR, storageName));
    const original = String(file.originalname || "upload").replace(/[\x00-\x1f\\/]/g, "_").slice(0, 200);
    await q("INSERT INTO files (id, owner_id, purpose, original_name, mime, size, storage_name, sha256) VALUES (?,?,?,?,?,?,?,?)", [id, ownerId || null, purpose, original, t.mime, file.size, storageName, sha]);
    return { id, mime: t.mime, kind: t.kind, size: file.size, name: original, storageName };
  } catch (e) { discard(file); throw e; }
}

// Remove a file only when nothing references it any more (profile photo, media item or site setting).
export async function deleteFileIfUnreferenced(id) {
  if (!id) return false;
  const used = await one(`SELECT 1 AS x FROM users WHERE photo_file_id = ? UNION SELECT 1 FROM media_items WHERE file_id = ? UNION SELECT 1 FROM site_settings WHERE value LIKE ? LIMIT 1`, [id, id, `%${id}%`]);
  if (used) return false;
  const f = await one("SELECT storage_name FROM files WHERE id = ?", [id]); if (!f) return false;
  await q("DELETE FROM files WHERE id = ?", [id]);
  fs.rmSync(path.join(STORAGE_DIR, path.basename(f.storage_name)), { force: true });
  return true;
}

// Short-lived signed links so <img>/<video> tags (which cannot send an Authorization header) can load protected files.
const sigOf = (id, exp) => crypto.createHmac("sha256", SECRET).update(`file:${id}:${exp}`).digest("hex").slice(0, 32);
export const signFile = (id, ttlSec = 3600) => { const exp = Math.floor(Date.now() / 1000) + ttlSec; return `/api/files/${id}?exp=${exp}&sig=${sigOf(id, exp)}`; };
export const publicFileUrl = (id) => `/api/files/${id}`;
export function validSig(id, exp, sig) {
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const a = Buffer.from(sigOf(id, Number(exp))), b = Buffer.from(String(sig));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const filePath = (storageName) => path.join(STORAGE_DIR, path.basename(storageName));
