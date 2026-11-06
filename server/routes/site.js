import { Router } from "express";
import { q } from "../db.js";
import { requireAuth } from "../auth.js";
import { ApiError, audit, clean, uid } from "../util.js";
import { deleteFileIfUnreferenced, receive, storeUpload } from "../services/files.js";
import { DEFAULTS, GROUPS, PLATFORMS, SANITIZE, customised, loadGroups, publicSite, socials } from "../services/site.js";

// Website content (CMS). Everything the public site shows comes from these tables; defaults apply until edited.
const r = Router();
const staff = requireAuth(["doctor", "admin"]);

// no-cache = always revalidate (ETag), so admin edits show immediately
r.get("/site", async (_, res) => { res.set("Cache-Control", "no-cache"); res.json(await publicSite()); });

r.get("/staff/site", staff, async (_, res) => res.json({ settings: await loadGroups(), defaults: DEFAULTS, customised: await customised(), social: await socials({ all: true }), platforms: PLATFORMS }));

r.put("/staff/site/:group", staff, async (req, res) => {
  const g = req.params.group; if (!GROUPS.includes(g)) throw new ApiError(404, "Unknown content group.");
  const cur = (await loadGroups())[g];
  const value = await SANITIZE[g](req.body || {}, cur);
  await q("INSERT INTO site_settings (skey, value, updated_by) VALUES (?,?,?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)", [g, JSON.stringify(value), req.user.id]);
  await audit(req.user.id, "site.update", "site", g, {});
  res.json(value);
});
r.delete("/staff/site/:group", staff, async (req, res) => { // reset a group to the built-in defaults
  const g = req.params.group; if (!GROUPS.includes(g)) throw new ApiError(404, "Unknown content group.");
  const cur = (await loadGroups())[g]; await q("DELETE FROM site_settings WHERE skey = ?", [g]);
  for (const id of [cur.logoFileId, cur.faviconFileId, cur.photoFileId]) await deleteFileIfUnreferenced(id);
  await audit(req.user.id, "site.reset", "site", g, {}); res.json(DEFAULTS[g]);
});

// Branding images: logo, favicon, hero photograph, doctor photograph.
const SLOTS = { logo: ["identity", "logoFileId"], favicon: ["identity", "faviconFileId"], hero: ["hero", "photoFileId"], doctor: ["doctor", "photoFileId"] };
r.post("/staff/site/asset/:slot", staff, receive("file"), async (req, res) => {
  const slot = SLOTS[req.params.slot]; if (!slot) throw new ApiError(404, "Unknown image slot.");
  const file = await storeUpload(req.file, { ownerId: req.user.id, purpose: "site", allow: ["image"], maxBytes: 8 * 1024 * 1024 });
  const [group, key] = slot, cur = (await loadGroups())[group], old = cur[key];
  await q("INSERT INTO site_settings (skey, value, updated_by) VALUES (?,?,?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)", [group, JSON.stringify({ ...cur, [key]: file.id }), req.user.id]);
  await deleteFileIfUnreferenced(old); await audit(req.user.id, "site.asset", "site", req.params.slot, { file: file.id });
  res.json(await publicSite());
});
r.delete("/staff/site/asset/:slot", staff, async (req, res) => {
  const slot = SLOTS[req.params.slot]; if (!slot) throw new ApiError(404, "Unknown image slot.");
  const [group, key] = slot, cur = (await loadGroups())[group], old = cur[key];
  await q("INSERT INTO site_settings (skey, value, updated_by) VALUES (?,?,?) ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)", [group, JSON.stringify({ ...cur, [key]: null }), req.user.id]);
  await deleteFileIfUnreferenced(old); await audit(req.user.id, "site.asset.remove", "site", req.params.slot, {});
  res.json(await publicSite());
});

// ---- footer social links ----
const linkBody = (b) => {
  if (!PLATFORMS.includes(b.platform)) throw new ApiError(400, "Choose a platform.");
  const url = clean(b.url, 300); if (!/^https:\/\/[^\s]+\.[^\s]+$/i.test(url)) throw new ApiError(400, "Enter a full https:// link.");
  return { platform: b.platform, label: clean(b.label, 80), url, enabled: b.enabled !== false };
};
r.post("/staff/social", staff, async (req, res) => {
  const b = linkBody(req.body || {}), id = uid("sl_"); const [{ n }] = await q("SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM social_links");
  await q("INSERT INTO social_links (id, platform, label, url, enabled, sort_order) VALUES (?,?,?,?,?,?)", [id, b.platform, b.label, b.url, b.enabled ? 1 : 0, n]);
  await audit(req.user.id, "social.create", "social", id, { platform: b.platform }); res.status(201).json(await socials({ all: true }));
});
r.put("/staff/social/order", staff, async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  for (let i = 0; i < ids.length; i++) await q("UPDATE social_links SET sort_order = ? WHERE id = ?", [i + 1, ids[i]]);
  res.json(await socials({ all: true }));
});
r.put("/staff/social/:id", staff, async (req, res) => {
  const b = linkBody(req.body || {}); const x = await q("UPDATE social_links SET platform=?, label=?, url=?, enabled=? WHERE id=?", [b.platform, b.label, b.url, b.enabled ? 1 : 0, req.params.id]);
  if (!x.affectedRows) throw new ApiError(404, "Link not found."); await audit(req.user.id, "social.update", "social", req.params.id, {}); res.json(await socials({ all: true }));
});
r.delete("/staff/social/:id", staff, async (req, res) => {
  const x = await q("DELETE FROM social_links WHERE id = ?", [req.params.id]); if (!x.affectedRows) throw new ApiError(404, "Link not found.");
  await audit(req.user.id, "social.delete", "social", req.params.id, {}); res.json(await socials({ all: true }));
});

export default r;
