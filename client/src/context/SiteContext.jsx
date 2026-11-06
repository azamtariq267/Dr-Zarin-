import { createContext, useContext, useEffect, useState } from "react";
import { api, assetUrl } from "../lib/api";
import { CREDENTIALS, DOCTOR, POSITIONS, SERVICES, STATS } from "../data/site";

// Public website content comes from the database (/api/site). Until it loads, the built-in defaults are used so the page never flashes empty.
const FALLBACK = {
  identity: { siteName: "ZarinCare", tagline: "", metaTitle: "", metaDescription: "", brandColor: "#7C3AED", logoUrl: null, faviconUrl: null },
  hero: { badge: "Advanced surgical care in Peshawar", headline1: "Precision in surgery,", headline2: "compassion in care.", text: "Prof. Dr. Muhammad Zarin is a General, Laparoscopic, Bariatric and Robotic Surgeon in Peshawar, bringing advanced surgical techniques together with patient-first care.", primaryLabel: "Meet Dr. Zarin", primaryLink: "/about", secondaryLabel: "Our specialties", secondaryLink: "/#specialties", photoUrl: null },
  doctor: { name: DOCTOR.name, title: DOCTOR.title, subtitle: DOCTOR.subtitle, photoUrl: null },
  credentials: CREDENTIALS, positions: POSITIONS, stats: STATS, services: SERVICES, about: { intro: "", sections: [] },
  sections: { order: ["slider", "credentials", "specialties", "services", "principles", "centers", "testimonials", "live", "contact"], visible: {} },
  footer: { about: "Prof. Dr. Muhammad Zarin, General, Laparoscopic, Bariatric and Robotic Surgeon, Peshawar.", address: "Peshawar, Pakistan", phone: "+92 333 9414477", email: "contact@zarincare.pk", copyright: "" }, social: [],
};
const Ctx = createContext({ site: FALLBACK, reload: () => {} });

const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("")}`; };

export function SiteProvider({ children }) {
  const [site, setSite] = useState(FALLBACK); const [loaded, setLoaded] = useState(false);
  const reload = () => api("/site").then((s) => { setSite({ ...FALLBACK, ...s }); setLoaded(true); }).catch(() => setLoaded(true));
  useEffect(() => { reload(); }, []);
  useEffect(() => {
    if (!loaded) return;
    const id = site.identity;
    if (id.metaTitle) document.title = id.metaTitle;
    let m = document.querySelector('meta[name="description"]'); if (!m) { m = document.createElement("meta"); m.name = "description"; document.head.appendChild(m); } if (id.metaDescription) m.content = id.metaDescription;
    if (id.faviconUrl) { let l = document.querySelector('link[rel="icon"]'); if (!l) { l = document.createElement("link"); l.rel = "icon"; document.head.appendChild(l); } l.removeAttribute("type"); l.href = assetUrl(id.faviconUrl); }
    const root = document.documentElement.style;
    if (/^#[0-9a-f]{6}$/i.test(id.brandColor || "") && id.brandColor.toLowerCase() !== "#7c3aed") { root.setProperty("--color-purple-600", id.brandColor); root.setProperty("--color-purple-700", shade(id.brandColor, 0.85)); root.setProperty("--color-purple-500", shade(id.brandColor, 1.15)); }
    else ["--color-purple-600", "--color-purple-700", "--color-purple-500"].forEach((k) => root.removeProperty(k));
  }, [site, loaded]);
  return <Ctx.Provider value={{ site, reload, loaded }}>{children}</Ctx.Provider>;
}
export const useSite = () => useContext(Ctx);
