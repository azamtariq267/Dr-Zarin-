import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { applySchema, pool } from "./db.js";
import { seedCenters, seedDemo } from "./seed.js";
import { ApiError } from "./util.js";
import authRouter from "./auth.js";
import publicRouter from "./routes/public.js";
import patientRouter from "./routes/patient.js";
import doctorRouter from "./routes/doctor.js";
import sessionsRouter from "./routes/sessions.js";
import filesRouter from "./routes/files.js";
import mediaRouter from "./routes/media.js";
import siteRouter from "./routes/site.js";
import aiRouter from "./routes/ai.js";
import adminRouter from "./routes/admin.js";
import { zoomConfigured } from "./services/meetings.js";
import { livekitConfigured } from "./services/livekit.js";
import { notifySessionMilestones } from "./services/session-notifications.js";

const app = express();
if (process.env.NODE_ENV === "production") {
  const missing = [];
  if (!process.env.FIREBASE_PROJECT_ID) missing.push("FIREBASE_PROJECT_ID");
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) missing.push("SMTP_USER and SMTP_PASS");
  if (missing.length) {
    console.error(`Production verification requires: ${missing.join(", ")}.`);
    process.exit(1);
  }
}
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
// CLIENT_URL may list several origins separated by commas (e.g. your dev URL and your deployed site).
app.use(cors({ origin: (process.env.CLIENT_URL || "http://localhost:5173").split(",").map((o) => o.trim()) }));
app.use(express.json({ limit: "20mb" }));
app.use("/api", authRouter, publicRouter, filesRouter, mediaRouter, siteRouter, aiRouter, adminRouter, patientRouter, doctorRouter, sessionsRouter);
app.use("/api", (_, res) => res.status(404).json({ message: "Not found." }));

// Central error handler: ApiError carries a safe message; anything else is logged and hidden from the client.
app.use((err, req, res, _next) => {
  if (err instanceof ApiError) return res.status(err.status).json({ message: err.message, ...err.extra });
  if (err?.type === "entity.too.large") return res.status(413).json({ message: "That upload is too large." });
  if (err?.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid request." });
  console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(500).json({ message: "Something went wrong. Please try again." });
});

const PORT = process.env.PORT || 5000;
try {
  if (process.env.NODE_ENV === "production" && process.env.SEED_DEMO === "true") {
    throw new Error("Demo accounts cannot be seeded in production.");
  }
  await applySchema();
  await seedCenters();
  if (process.env.SEED_DEMO === "true") {
    if (await seedDemo()) console.log("Seeded local demo accounts. Do not use demo credentials in production.");
  }
  const runSessionNotifications = () => notifySessionMilestones().catch((e) => console.error("Session reminder delivery failed:", e));
  runSessionNotifications();
  setInterval(runSessionNotifications, 30_000).unref();
  app.listen(PORT, () => console.log(`ZarinCare API running on http://localhost:${PORT} (MySQL: ${process.env.DB_NAME || "zarincare"}, Zoom: ${zoomConfigured() ? "connected" : "not configured"}, LiveKit: ${livekitConfigured() ? "connected" : "not configured"})`));
} catch (e) {
  console.error("Could not start:", e.code === "ECONNREFUSED" ? "MySQL is not reachable. Start MySQL and check DB_HOST/DB_PORT in server/.env." : e.message);
  await pool.end().catch(() => {});
  process.exit(1);
}
