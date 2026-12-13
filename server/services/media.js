import { q } from "../db.js";
import { pktToUtc, utcToPkt } from "../util.js";
import { publicFileUrl, signFile } from "./files.js";

// A media item is "live" only when published and inside its optional schedule window.
export const PUBLISHED_SQL = "m.published = 1 AND (m.publish_from IS NULL OR m.publish_from <= UTC_TIMESTAMP()) AND (m.publish_to IS NULL OR m.publish_to >= UTC_TIMESTAMP())";
export const VIS_FOR = (u) => (u ? "m.visibility IN ('public','trainees')" : "m.visibility = 'public'");

export const slugify = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80) || "category";

export const ITEM_SQL = `SELECT m.*, f.mime, f.size, f.original_name, c.name AS category_name FROM media_items m JOIN files f ON f.id = m.file_id LEFT JOIN media_categories c ON c.id = m.category_id`;

const nowUtc = () => new Date().toISOString().slice(0, 19).replace("T", " ");
export function mapItem(r, { staff = false } = {}) {
  const live = r.published && (!r.publish_from || r.publish_from <= nowUtc()) && (!r.publish_to || r.publish_to >= nowUtc());
  const open = r.visibility === "public" && live;                 // anything else is served through short-lived signed links
  return {
    id: r.id, title: r.title, description: r.description || "", altText: r.alt_text || "", type: r.type, mime: r.mime, size: Number(r.size),
    category: r.category_id ? { id: r.category_id, name: r.category_name } : null,
    featured: !!r.featured, createdAt: r.created_at,
    url: open ? (r.imagekit_url || publicFileUrl(r.file_id)) : signFile(r.file_id, 3600),
    ...(staff ? { visibility: r.visibility, published: !!r.published, sortOrder: r.sort_order, publishFrom: utcToPkt(r.publish_from), publishTo: utcToPkt(r.publish_to), live, originalName: r.original_name } : { visibility: r.visibility }),
  };
}
export const schedule = (b) => ({ from: pktToUtc(b.publishFrom), to: pktToUtc(b.publishTo) });
export const nextOrder = async () => ((await q("SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM media_items"))[0].n);
