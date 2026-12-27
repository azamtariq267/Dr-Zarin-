import { Router } from "express";
import { q, one } from "../db.js";
import { requireAuth } from "../auth.js";
import { ApiError, ISO, clean, isoUtc, uid } from "../util.js";
import { getCenter, listCenters, mapCenter, slotTimes, takenTimes } from "../services/availability.js";
import { approvedDoctors, getDoctor } from "../services/users.js";

const r = Router();
const doc = requireAuth("doctor");

r.get("/health", async (_, res) => { await q("SELECT 1"); res.json({ ok: true }); });

r.get("/doctors", async (_, res) => {
  res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=30");
  res.json((await approvedDoctors()).map((d) => ({ id: d.id, name: d.name, specialization: d.specialization, fee: d.fee || 3000, workplace: d.workplace || d.hospital || "" })));
});

r.get("/doctors/:id/slots", async (req, res) => {
  const { date, center: ref } = req.query;
  if (!ISO.test(date || "")) throw new ApiError(400, "Invalid date.");
  const d = await getDoctor(req.params.id), c = await getCenter(ref);
  if (!d || !c || c.active === false) return res.json({ slots: [], unavailable: false });
  const { blocked, times } = await slotTimes(d.id, c, date);
  const taken = await takenTimes(d.id, date);
  res.json({ unavailable: blocked, slots: times.map((t) => ({ time: t, available: !taken.includes(t) })) });
});

// ---- centers: public read of active centers; the doctor manages them ----
r.get("/centers", async (_, res) => {
  res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=30");
  res.json(await listCenters());
});
r.get("/centers/manage", doc, async (_, res) => res.json(await listCenters({ all: true })));
const centerBody = (b, base = {}) => {
  const c = { ...base, ...b };
  if (!String(c.name || "").trim() || !String(c.address || "").trim()) throw new ApiError(400, "Name and address are required.");
  return { name: clean(c.name, 190), city: clean(c.city, 80), address: clean(c.address, 255), mapQuery: clean(c.mapQuery || `${c.name} ${c.city}`, 255), phone: clean(c.phone, 40), schedule: Array.isArray(c.schedule) ? c.schedule : [], active: c.active !== false, latitude: c.latitude === "" || c.latitude == null ? null : Number(c.latitude), longitude: c.longitude === "" || c.longitude == null ? null : Number(c.longitude) };
};
r.post("/centers", doc, async (req, res) => {
  const c = centerBody(req.body || {}), id = uid("c_");
  await q("INSERT INTO centers (id, name, city, address, map_query, phone, active, schedule, latitude, longitude) VALUES (?,?,?,?,?,?,?,?,?,?)", [id, c.name, c.city, c.address, c.mapQuery, c.phone, c.active ? 1 : 0, JSON.stringify(c.schedule), c.latitude, c.longitude]);
  res.status(201).json(mapCenter(await one("SELECT * FROM centers WHERE id = ?", [id])));
});
r.put("/centers/:id", doc, async (req, res) => {
  const row = await one("SELECT * FROM centers WHERE id = ?", [req.params.id]); if (!row) throw new ApiError(404, "Center not found.");
  const c = centerBody(req.body || {}, mapCenter(row));
  await q("UPDATE centers SET name=?, city=?, address=?, map_query=?, phone=?, active=?, schedule=?, latitude=?, longitude=? WHERE id=?", [c.name, c.city, c.address, c.mapQuery, c.phone, c.active ? 1 : 0, JSON.stringify(c.schedule), c.latitude, c.longitude, req.params.id]);
  res.json(mapCenter(await one("SELECT * FROM centers WHERE id = ?", [req.params.id])));
});
r.delete("/centers/:id", doc, async (req, res) => {
  const x = await q("DELETE FROM centers WHERE id = ?", [req.params.id]); if (!x.affectedRows) throw new ApiError(404, "Center not found.");
  await q("DELETE FROM availability_weekly WHERE center_id = ?", [req.params.id]); await q("UPDATE time_off SET center_id = NULL WHERE center_id = ?", [req.params.id]);
  res.json({ ok: true });
});

// ---- testimonials ----
const mapT = (t) => ({ id: t.id, name: t.name, procedure: t.procedure_name, rating: t.rating, comment: t.comment, status: t.status, featured: !!t.featured, createdAt: isoUtc(t.created_at) });
r.get("/testimonials", async (_, res) => {
  res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=30");
  res.json((await q("SELECT * FROM testimonials WHERE status = 'approved' ORDER BY featured DESC, created_at DESC")).map(mapT));
});
r.post("/testimonials", async (req, res) => {
  const { name, procedure, rating, comment } = req.body || {};
  if (!name || !comment || !rating) throw new ApiError(400, "Name, rating and comment are required.");
  const id = uid("t_");
  await q("INSERT INTO testimonials (id, name, procedure_name, rating, comment, status) VALUES (?,?,?,?,?, 'pending')", [id, clean(name, 120), clean(procedure, 120) || "Patient", Math.min(5, Math.max(1, Number(rating) || 5)), clean(comment, 2000)]);
  res.status(201).json(mapT(await one("SELECT * FROM testimonials WHERE id = ?", [id])));
});
r.get("/doctor/testimonials", doc, async (_, res) => res.json((await q("SELECT * FROM testimonials ORDER BY created_at DESC")).map(mapT)));
r.patch("/doctor/testimonials/:id", doc, async (req, res) => {
  const t = await one("SELECT * FROM testimonials WHERE id = ?", [req.params.id]); if (!t) throw new ApiError(404, "Not found.");
  if (["approved", "rejected"].includes(req.body?.status)) await q("UPDATE testimonials SET status = ? WHERE id = ?", [req.body.status, t.id]);
  if (typeof req.body?.featured === "boolean") await q("UPDATE testimonials SET featured = ? WHERE id = ?", [req.body.featured ? 1 : 0, t.id]);
  res.json(mapT(await one("SELECT * FROM testimonials WHERE id = ?", [t.id])));
});
r.delete("/doctor/testimonials/:id", doc, async (req, res) => { await q("DELETE FROM testimonials WHERE id = ?", [req.params.id]); res.json({ ok: true }); });

// ---- notifications (any signed-in user) ----
const any = requireAuth();
r.get("/notifications", any, async (req, res) => res.json((await q("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50", [req.user.id])).map((n) => ({ id: n.id, userId: n.user_id, text: n.text, link: n.link, read: !!n.is_read, createdAt: isoUtc(n.created_at) }))));
r.post("/notifications/read", any, async (req, res) => { await q("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [req.user.id]); res.json({ ok: true }); });

export default r;
