import { q, one } from "../db.js";
import { ApiError, clean, j } from "../util.js";
import { publicFileUrl } from "./files.js";

// Defaults reproduce the current public content, so an untouched site looks exactly as before.
export const DEFAULTS = {
  identity: { siteName: "ZarinCare", tagline: "Surgical care in Peshawar", metaTitle: "Prof. Dr. Muhammad Zarin | General, Laparoscopic & Bariatric Surgeon", metaDescription: "Prof. Dr. Muhammad Zarin is a General, Laparoscopic, Bariatric and Robotic Surgeon in Peshawar.", brandColor: "#7C3AED", logoFileId: null, faviconFileId: null },
  hero: { badge: "Advanced surgical care in Peshawar", headline1: "Precision in surgery,", headline2: "compassion in care.", text: "Prof. Dr. Muhammad Zarin is a General, Laparoscopic, Bariatric and Robotic Surgeon in Peshawar, bringing advanced surgical techniques together with patient-first care.", primaryLabel: "Meet Dr. Zarin", primaryLink: "/about", secondaryLabel: "Our specialties", secondaryLink: "/#specialties", photoFileId: null },
  doctor: { name: "Prof. Dr. Muhammad Zarin", title: "General, Laparoscopic & Bariatric Surgeon", subtitle: "Robotic Surgeon", photoFileId: null },
  credentials: [{ label: "MBBS", note: "Medical degree" }, { label: "FCPS (Surgery)", note: "Fellowship of the College of Physicians and Surgeons" }, { label: "FMAS (India)", note: "Fellow, Minimal Access Surgery" }, { label: "Advanced Laparoscopy Fellowship", note: "University of Strasbourg, France" }],
  positions: [{ role: "Professor of Surgery", place: "Khyber Medical College" }, { role: "Visiting Surgeon", place: "Khyber Teaching Hospital, Peshawar" }],
  stats: [{ value: "19+", label: "Years experience" }, { value: "8,000+", label: "Patients treated" }, { value: "4", label: "Core specialties" }],
  services: [{ title: "Surgical consultation", text: "Assessment, diagnosis and a clear explanation of treatment options." }, { title: "Pre-operative assessment", text: "Preparation and investigations before a planned procedure." }, { title: "Post-operative review", text: "Structured follow-up to check recovery and answer questions." }, { title: "Follow-up visits", text: "Ongoing review of existing conditions and treatment plans." }],
  about: { intro: "", sections: [] },
  sections: { order: ["slider", "credentials", "specialties", "services", "principles", "centers", "testimonials", "live", "contact"], visible: { slider: true, credentials: true, specialties: true, services: true, principles: true, centers: true, testimonials: true, live: true, contact: true } },
  footer: { about: "Prof. Dr. Muhammad Zarin, General, Laparoscopic, Bariatric and Robotic Surgeon, Peshawar.", address: "Peshawar, Pakistan", phone: "+92 333 9414477", email: "contact@zarincare.pk", copyright: "" },
};
export const GROUPS = Object.keys(DEFAULTS);
export const PLATFORMS = ["facebook", "instagram", "tiktok", "youtube", "x", "whatsapp", "linkedin", "website", "other"];
export const SECTION_KEYS = DEFAULTS.sections.order;

const str = (v, n, req = false, label = "This field") => { const s = clean(v, n); if (req && !s) throw new ApiError(400, `${label} is required.`); return s; };
const link = (v, label) => { const s = clean(v, 300); if (s && !/^(\/[^\s]*|https:\/\/[^\s]+)$/.test(s)) throw new ApiError(400, `${label} must be a page on this site (like /about) or an https:// link.`); return s; };
const list = (v, max, label, mapper) => { if (!Array.isArray(v)) throw new ApiError(400, `${label} must be a list.`); if (v.length > max) throw new ApiError(400, `${label} can have at most ${max} entries.`); return v.map(mapper); };

// Validate and normalise one settings group. Unknown keys are dropped.
export const SANITIZE = {
  identity: async (b, cur) => {
    const color = clean(b.brandColor, 9); if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) throw new ApiError(400, "Brand color must be a hex value like #7C3AED.");
    return { siteName: str(b.siteName, 60, true, "Website name"), tagline: str(b.tagline, 120), metaTitle: str(b.metaTitle, 120), metaDescription: str(b.metaDescription, 300), brandColor: color || DEFAULTS.identity.brandColor, logoFileId: cur.logoFileId ?? null, faviconFileId: cur.faviconFileId ?? null };
  },
  hero: async (b, cur) => ({ badge: str(b.badge, 80), headline1: str(b.headline1, 80, true, "Headline"), headline2: str(b.headline2, 80), text: str(b.text, 500), primaryLabel: str(b.primaryLabel, 40), primaryLink: link(b.primaryLink, "Primary link"), secondaryLabel: str(b.secondaryLabel, 40), secondaryLink: link(b.secondaryLink, "Secondary link"), photoFileId: cur.photoFileId ?? null }),
  doctor: async (b, cur) => ({ name: str(b.name, 100, true, "Doctor's name"), title: str(b.title, 120), subtitle: str(b.subtitle, 120), photoFileId: cur.photoFileId ?? null }),
  credentials: async (b) => list(b.items, 20, "Qualifications", (x) => ({ label: str(x.label, 100, true, "Qualification"), note: str(x.note, 160) })),
  positions: async (b) => list(b.items, 12, "Positions", (x) => ({ role: str(x.role, 100, true, "Role"), place: str(x.place, 160) })),
  stats: async (b) => list(b.items, 6, "Statistics", (x) => ({ value: str(x.value, 16, true, "Value"), label: str(x.label, 40, true, "Label") })),
  services: async (b) => list(b.items, 12, "Services", (x) => ({ title: str(x.title, 80, true, "Service title"), text: str(x.text, 240) })),
  about: async (b) => ({ intro: str(b.intro, 4000), sections: list(b.sections || [], 20, "About sections", (x) => ({ heading: str(x.heading, 100, true, "Section heading"), text: str(x.text, 4000) })) }),
  sections: async (b) => {
    const order = [...new Set((b.order || []).filter((k) => SECTION_KEYS.includes(k)))]; for (const k of SECTION_KEYS) if (!order.includes(k)) order.push(k);
    return { order, visible: Object.fromEntries(SECTION_KEYS.map((k) => [k, b.visible?.[k] !== false])) };
  },
  footer: async (b) => ({ about: str(b.about, 300), address: str(b.address, 160), phone: str(b.phone, 40), email: str(b.email, 120), copyright: str(b.copyright, 120) }),
};

export async function loadGroups() {
  const rows = await q("SELECT skey, value FROM site_settings");
  const stored = Object.fromEntries(rows.map((r) => [r.skey, j(r.value, null)]));
  return Object.fromEntries(GROUPS.map((g) => [g, stored[g] ?? DEFAULTS[g]]));
}
export const customised = async () => (await q("SELECT skey FROM site_settings")).map((r) => r.skey);

export async function socials({ all = false } = {}) {
  return (await q(`SELECT id, platform, label, url, enabled, sort_order AS sortOrder FROM social_links ${all ? "" : "WHERE enabled = 1"} ORDER BY sort_order, label`)).map((s) => ({ ...s, enabled: !!s.enabled }));
}
const asset = (id) => (id ? publicFileUrl(id) : null);
export async function publicSite() {
  const g = await loadGroups();
  return { ...g, identity: { ...g.identity, logoUrl: asset(g.identity.logoFileId), faviconUrl: asset(g.identity.faviconFileId) }, hero: { ...g.hero, photoUrl: asset(g.hero.photoFileId) }, doctor: { ...g.doctor, photoUrl: asset(g.doctor.photoFileId) }, social: await socials() };
}
