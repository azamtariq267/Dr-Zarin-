import { Router } from "express";
import { q, one, tx } from "../db.js";
import { requireAuth } from "../auth.js";
import { ApiError, audit, clean, uid } from "../util.js";
import { deleteFileIfUnreferenced, filePath, receive, storeUpload } from "../services/files.js";
import { deletePublicMedia, imagekitConfigured, uploadPublicMedia } from "../services/imagekit.js";
import { ITEM_SQL, PUBLISHED_SQL, VIS_FOR, mapItem, nextOrder, schedule, slugify } from "../services/media.js";
import { viewer } from "../services/viewer.js";

// One source of truth: the homepage slider, the public gallery and the admin library all read media_items.
const r = Router();
const staff = requireAuth(["doctor", "admin"]);
const bool = (v) => v === true || v === "true" || v === "1" || v === 1 || v === "on";
const VIS = ["public", "trainees", "private"];
const eligibleForCdn = (item) => item.visibility === "public" && bool(item.published) && ["image", "video"].includes(item.type);
const canUseCdn = (item) => imagekitConfigured() && eligibleForCdn(item);

async function syncPublicMedia(item, storageName, originalName) {
  if (!canUseCdn(item)) return null;
  return uploadPublicMedia(filePath(storageName), originalName);
}

// ---------------- public ----------------
r.get("/slider", async (_, res) => {
  res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=30");
  const rows = await q(`${ITEM_SQL} WHERE ${PUBLISHED_SQL} AND m.visibility = 'public' AND m.featured = 1 AND m.type IN ('image','video') ORDER BY m.sort_order, m.created_at DESC LIMIT 12`);
  res.json(rows.map((x) => mapItem(x)));
});

r.get("/gallery", async (req, res) => {
  const u = await viewer(req);
  res.set("Cache-Control", u ? "private, no-store" : "public, max-age=30, stale-while-revalidate=30");
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(48, Math.max(1, Number(req.query.limit) || 24));
  const where = [PUBLISHED_SQL, VIS_FOR(u), "m.type IN ('image','video')"], p = [];
  if (req.query.cat) { where.push("m.category_id = ?"); p.push(String(req.query.cat)); }
  if (["image", "video"].includes(req.query.type)) { where.push("m.type = ?"); p.push(req.query.type); }
  if (req.query.q) { where.push("(m.title LIKE ? OR m.description LIKE ?)"); const l = `%${String(req.query.q).replace(/[%_]/g, "").slice(0, 60)}%`; p.push(l, l); }
  const [{ n }] = await q(`SELECT COUNT(*) AS n FROM media_items m WHERE ${where.join(" AND ")}`, p);
  const rows = await q(`${ITEM_SQL} WHERE ${where.join(" AND ")} ORDER BY m.sort_order, m.created_at DESC LIMIT ? OFFSET ?`, [...p, limit, (page - 1) * limit]);
  res.json({ items: rows.map((x) => mapItem(x)), total: n, page, pages: Math.max(1, Math.ceil(n / limit)) });
});
r.get("/gallery/categories", async (req, res) => {
  const u = await viewer(req);
  res.set("Cache-Control", u ? "private, no-store" : "public, max-age=30, stale-while-revalidate=30");
  res.json(await q(`SELECT c.id, c.name, c.slug, COUNT(m.id) AS count FROM media_categories c JOIN media_items m ON m.category_id = c.id AND ${PUBLISHED_SQL} AND ${VIS_FOR(u)} AND m.type IN ('image','video') GROUP BY c.id ORDER BY c.sort_order, c.name`));
});
// Exact item for deep links (?item=ID), even when it is not on the current gallery page.
r.get("/gallery/:id", async (req, res) => {
  const u = await viewer(req);
  res.set("Cache-Control", u ? "private, no-store" : "public, max-age=30, stale-while-revalidate=30");
  const row = await one(`${ITEM_SQL} WHERE m.id = ? AND ${PUBLISHED_SQL} AND ${VIS_FOR(u)} AND m.type IN ('image','video')`, [req.params.id]);
  if (!row) throw new ApiError(404, "This item is not available.");
  res.json(mapItem(row));
});

// ---------------- staff: categories ----------------
r.get("/staff/media/categories", staff, async (_, res) => res.json(await q("SELECT c.id, c.name, c.slug, c.sort_order AS sortOrder, (SELECT COUNT(*) FROM media_items m WHERE m.category_id = c.id) AS count FROM media_categories c ORDER BY c.sort_order, c.name")));
r.post("/staff/media/categories", staff, async (req, res) => {
  const name = clean(req.body?.name, 80); if (name.length < 2) throw new ApiError(400, "Enter a category name.");
  const id = uid("mc_"); const [{ n }] = await q("SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM media_categories");
  try { await q("INSERT INTO media_categories (id, name, slug, sort_order) VALUES (?,?,?,?)", [id, name, slugify(name), n]); } catch (e) { if (e.code === "ER_DUP_ENTRY") throw new ApiError(409, "A category with that name already exists."); throw e; }
  await audit(req.user.id, "category.create", "media_category", id, { name });
  res.status(201).json({ id, name, slug: slugify(name), count: 0 });
});
r.put("/staff/media/categories/:id", staff, async (req, res) => {
  const name = clean(req.body?.name, 80); if (name.length < 2) throw new ApiError(400, "Enter a category name.");
  try { const x = await q("UPDATE media_categories SET name = ?, slug = ? WHERE id = ?", [name, slugify(name), req.params.id]); if (!x.affectedRows) throw new ApiError(404, "Category not found."); } catch (e) { if (e.code === "ER_DUP_ENTRY") throw new ApiError(409, "A category with that name already exists."); throw e; }
  await audit(req.user.id, "category.rename", "media_category", req.params.id, { name });
  res.json({ id: req.params.id, name });
});
r.delete("/staff/media/categories/:id", staff, async (req, res) => {
  const x = await q("DELETE FROM media_categories WHERE id = ?", [req.params.id]); if (!x.affectedRows) throw new ApiError(404, "Category not found.");
  await audit(req.user.id, "category.delete", "media_category", req.params.id, {});
  res.json({ ok: true });                                           // items keep existing, becoming uncategorised
});

// ---------------- staff: items ----------------
async function categoryFrom(b) {
  if (b.newCategory && clean(b.newCategory, 80).length >= 2) {
    const name = clean(b.newCategory, 80), ex = await one("SELECT id FROM media_categories WHERE name = ?", [name]);
    if (ex) return ex.id;
    const id = uid("mc_"); const [{ n }] = await q("SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM media_categories");
    await q("INSERT INTO media_categories (id, name, slug, sort_order) VALUES (?,?,?,?)", [id, name, slugify(name), n]); return id;
  }
  if (!b.categoryId) return null;
  if (!(await one("SELECT 1 AS x FROM media_categories WHERE id = ?", [b.categoryId]))) throw new ApiError(400, "That category does not exist.");
  return b.categoryId;
}
function fields(b, base = {}) {
  const f = { ...base };
  if ("title" in b) { f.title = clean(b.title, 190); if (f.title.length < 2) throw new ApiError(400, "Enter a title."); }
  if ("description" in b) f.description = clean(b.description, 4000);
  if ("altText" in b) f.alt_text = clean(b.altText, 250);
  if ("visibility" in b) { if (!VIS.includes(b.visibility)) throw new ApiError(400, "Choose who can see this item."); f.visibility = b.visibility; }
  if ("published" in b) f.published = bool(b.published) ? 1 : 0;
  if ("featured" in b) f.featured = bool(b.featured) ? 1 : 0;
  if ("publishFrom" in b || "publishTo" in b) { const s = schedule(b); f.publish_from = s.from; f.publish_to = s.to; if (s.from && s.to && s.from > s.to) throw new ApiError(400, "The end of the schedule must be after its start."); }
  return f;
}

r.get("/staff/media", staff, async (req, res) => {
  const where = ["1=1"], p = [];
  if (req.query.cat === "none") where.push("m.category_id IS NULL"); else if (req.query.cat) { where.push("m.category_id = ?"); p.push(String(req.query.cat)); }
  if (["image", "video", "document"].includes(req.query.type)) { where.push("m.type = ?"); p.push(req.query.type); }
  if (req.query.status === "published") where.push("m.published = 1"); if (req.query.status === "draft") where.push("m.published = 0");
  if (VIS.includes(req.query.visibility)) { where.push("m.visibility = ?"); p.push(req.query.visibility); }
  if (req.query.q) { where.push("(m.title LIKE ? OR m.description LIKE ?)"); const l = `%${String(req.query.q).replace(/[%_]/g, "").slice(0, 60)}%`; p.push(l, l); }
  const sort = { newest: "m.created_at DESC", oldest: "m.created_at ASC", title: "m.title ASC", order: "m.sort_order, m.created_at DESC" }[req.query.sort] || "m.sort_order, m.created_at DESC";
  res.json((await q(`${ITEM_SQL} WHERE ${where.join(" AND ")} ORDER BY ${sort}`, p)).map((x) => mapItem(x, { staff: true })));
});

r.post("/staff/media", staff, receive("file"), async (req, res) => {
  const b = req.body || {};
  const file = await storeUpload(req.file, { ownerId: req.user.id, purpose: "media", allow: ["image", "video", "document"] });
  let id;
  let cdn;
  try {
    const f = fields({ ...b, title: b.title || file.name.replace(/\.[^.]+$/, ""), visibility: b.visibility || "private" }, { description: "", alt_text: "", published: 0, featured: 0, publish_from: null, publish_to: null });
    cdn = await syncPublicMedia({ ...f, type: file.kind }, file.storageName, file.name);
    const cat = await categoryFrom(b); id = uid("m_");
    await q("INSERT INTO media_items (id, title, description, alt_text, type, file_id, category_id, visibility, published, featured, sort_order, publish_from, publish_to, created_by, imagekit_file_id, imagekit_url) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [id, f.title, f.description, f.alt_text, file.kind, file.id, cat, f.visibility, f.published, f.featured, await nextOrder(), f.publish_from, f.publish_to, req.user.id, cdn?.fileId || null, cdn?.url || null]);
  } catch (e) {
    if (cdn?.fileId) await deletePublicMedia(cdn.fileId).catch((cleanupError) => console.error("ImageKit cleanup after failed media creation failed:", cleanupError?.message || "unknown error"));
    await deleteFileIfUnreferenced(file.id);
    throw e;
  }
  await audit(req.user.id, "media.create", "media", id, { published: !!bool(b.published), visibility: b.visibility });
  res.status(201).json(mapItem(await one(`${ITEM_SQL} WHERE m.id = ?`, [id]), { staff: true }));
});

r.put("/staff/media/order", staff, async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : []; if (!ids.length) throw new ApiError(400, "Nothing to reorder.");
  await tx(async (c) => { for (let i = 0; i < ids.length; i++) await q("UPDATE media_items SET sort_order = ? WHERE id = ?", [i + 1, ids[i]], c); });
  res.json({ ok: true });
});

r.put("/staff/media/:id", staff, async (req, res) => {
  const row = await one("SELECT * FROM media_items WHERE id = ?", [req.params.id]); if (!row) throw new ApiError(404, "Media item not found.");
  const b = req.body || {}, f = fields(b);
  if ("categoryId" in b || "newCategory" in b) f.category_id = await categoryFrom(b);
  const next = { ...row, ...f };
  let cdn = row.imagekit_file_id ? { fileId: row.imagekit_file_id, url: row.imagekit_url } : null;
  if (canUseCdn(next) && !cdn) {
    const file = await one("SELECT storage_name, original_name FROM files WHERE id = ?", [row.file_id]);
    if (file) cdn = await syncPublicMedia(next, file.storage_name, file.original_name);
  }
  const removeCdn = !eligibleForCdn(next) && row.imagekit_file_id;
  if (removeCdn && !imagekitConfigured()) throw new ApiError(503, "Configure ImageKit on the server before making this CDN-backed item private or unpublished.");
  const sets = Object.keys(f).map((k) => `${k} = ?`);
  if (cdn && !row.imagekit_file_id) {
    sets.push("imagekit_file_id = ?", "imagekit_url = ?");
    f.imagekit_file_id = cdn.fileId;
    f.imagekit_url = cdn.url;
  }
  if (removeCdn) {
    sets.push("imagekit_file_id = NULL", "imagekit_url = NULL");
  }
  try {
    if (sets.length) await q(`UPDATE media_items SET ${sets.join(", ")} WHERE id = ?`, [...Object.values(f), row.id]);
  } catch (error) {
    if (cdn?.fileId && !row.imagekit_file_id) await deletePublicMedia(cdn.fileId).catch((cleanupError) => console.error("ImageKit cleanup after failed media update failed:", cleanupError?.message || "unknown error"));
    throw error;
  }
  if (removeCdn) {
    try { await deletePublicMedia(row.imagekit_file_id); }
    catch (error) {
      await q("UPDATE media_items SET imagekit_file_id = ?, imagekit_url = ? WHERE id = ?", [row.imagekit_file_id, row.imagekit_url, row.id]);
      throw error;
    }
  }
  await audit(req.user.id, "media.update", "media", row.id, { changed: Object.keys(f) });
  res.json(mapItem(await one(`${ITEM_SQL} WHERE m.id = ?`, [row.id]), { staff: true }));
});

r.post("/staff/media/:id/replace", staff, receive("file"), async (req, res) => {
  const row = await one("SELECT * FROM media_items WHERE id = ?", [req.params.id]);
  if (!row) throw new ApiError(404, "Media item not found.");
  if (row.imagekit_file_id && !imagekitConfigured()) throw new ApiError(503, "Configure ImageKit on the server before replacing this CDN-backed item.");
  const file = await storeUpload(req.file, { ownerId: req.user.id, purpose: "media", allow: ["image", "video", "document"] });
  let cdn;
  try {
    cdn = await syncPublicMedia({ ...row, type: file.kind }, file.storageName, file.name);
    await q("UPDATE media_items SET file_id = ?, type = ?, imagekit_file_id = ?, imagekit_url = ? WHERE id = ?", [file.id, file.kind, cdn?.fileId || null, cdn?.url || null, row.id]);
  } catch (error) {
    if (cdn?.fileId) await deletePublicMedia(cdn.fileId).catch((cleanupError) => console.error("ImageKit cleanup after failed media replacement failed:", cleanupError?.message || "unknown error"));
    await deleteFileIfUnreferenced(file.id);
    throw error;
  }
  if (row.imagekit_file_id) await deletePublicMedia(row.imagekit_file_id);
  await deleteFileIfUnreferenced(row.file_id);
  await audit(req.user.id, "media.replace", "media", row.id, { file: file.id });
  res.json(mapItem(await one(`${ITEM_SQL} WHERE m.id = ?`, [row.id]), { staff: true }));
});

r.delete("/staff/media/:id", staff, async (req, res) => {
  const row = await one("SELECT * FROM media_items WHERE id = ?", [req.params.id]); if (!row) throw new ApiError(404, "Media item not found.");
  if (row.imagekit_file_id) await deletePublicMedia(row.imagekit_file_id);
  await q("DELETE FROM media_items WHERE id = ?", [row.id]);
  await deleteFileIfUnreferenced(row.file_id);
  await audit(req.user.id, "media.delete", "media", row.id, { title: row.title });
  res.json({ ok: true });
});

export default r;
