import { Router } from "express";
import { q } from "../db.js";
import { requireAuth } from "../auth.js";

const r = Router();
r.get("/admin/overview", requireAuth("admin"), async (_, res) => {
  const [users] = await q("SELECT SUM(role='patient') AS patients, SUM(role='trainee' AND status='approved') AS trainees, SUM(role='trainee' AND status='pending' AND verified=1) AS pendingTrainees, SUM(role='doctor') AS doctors FROM users WHERE disabled_at IS NULL");
  const [media] = await q("SELECT COUNT(*) AS total, SUM(published=1) AS published, SUM(featured=1 AND published=1 AND visibility='public') AS onSlider FROM media_items");
  const [appts] = await q("SELECT SUM(status='pending') AS pending, SUM(status='confirmed') AS confirmed, SUM(status='completed') AS completed FROM appointments WHERE deleted_at IS NULL");
  const [sess] = await q("SELECT SUM(status='scheduled') AS upcoming, SUM(status='live') AS live FROM sessions WHERE deleted_at IS NULL");
  const num = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v || 0)]));
  res.json({ users: num(users), media: num(media), appointments: num(appts), sessions: num(sess) });
});
export default r;
