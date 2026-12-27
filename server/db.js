import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const here = path.dirname(fileURLToPath(import.meta.url));
const cfg = { host: process.env.DB_HOST || "127.0.0.1", port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER || "root", password: process.env.DB_PASSWORD || "" };
export const DB_NAME = process.env.DB_NAME || "zarincare";

// dateStrings keeps DATE/TIME/DATETIME as plain strings, so appointment dates never shift with the server time zone.
const poolSize = Math.min(100, Math.max(1, Number.parseInt(process.env.DB_POOL_SIZE || "10", 10) || 10));
export const pool = mysql.createPool({ ...cfg, database: DB_NAME, waitForConnections: true, connectionLimit: poolSize, dateStrings: true, charset: "utf8mb4", timezone: "Z" });
pool.on("connection", (c) => c.query("SET time_zone = '+00:00'"));

export const q = async (sql, params = [], conn) => (await (conn || pool).query(sql, params))[0];
export const one = async (sql, params = [], conn) => (await q(sql, params, conn))[0] || null;

export async function tx(fn) {
  const c = await pool.getConnection();
  try { await c.beginTransaction(); const r = await fn(c); await c.commit(); return r; }
  catch (e) { await c.rollback(); throw e; }
  finally { c.release(); }
}

// Creates the database (if the MySQL user may) and applies sql/schema.sql. Safe to run repeatedly.
export async function applySchema() {
  const admin = await mysql.createConnection({ ...cfg, multipleStatements: true });
  try {
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4`);
    await admin.query(`USE \`${DB_NAME}\``);
    await admin.query(fs.readFileSync(path.join(here, "sql", "schema.sql"), "utf8"));
    // Numbered migrations (sql/migrations/NNN_name.sql) run once each and are recorded in schema_migrations.
    await admin.query("CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(120) NOT NULL PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB");
    const dir = path.join(here, "sql", "migrations");
    const done = new Set((await admin.query("SELECT name FROM schema_migrations"))[0].map((r) => r.name));
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort() : []) {
      if (done.has(f)) continue;
      await admin.query(fs.readFileSync(path.join(dir, f), "utf8"));
      await admin.query("INSERT INTO schema_migrations (name) VALUES (?)", [f]);
      console.log(`Applied migration ${f}`);
    }
  } finally { await admin.end(); }
}
