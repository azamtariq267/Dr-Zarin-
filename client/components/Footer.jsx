import { Link } from "react-router-dom";
import { Mail, MapPin, Phone } from "lucide-react";
import { NAV_LINKS } from "./navLinks";
import logoDefault from "../src/assets/logo-sm.png";
import { useSite } from "../src/context/SiteContext";
import { assetUrl } from "../src/lib/api";

const SOCIAL = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", x: "X", whatsapp: "WhatsApp", linkedin: "LinkedIn", website: "Website", other: "Link" };

export default function Footer() {
  const { site } = useSite(); const f = site.footer; const logo = assetUrl(site.identity.logoUrl) || logoDefault;
  return (
    <footer className="relative mt-40 w-full px-6 md:px-16 lg:px-24 xl:px-32">
      <div className="pointer-events-none absolute -top-20 right-0 h-80 w-full max-w-4xl rounded-full bg-purple-500/10 blur-3xl dark:bg-purple-500/10" />
      <div className="relative flex flex-col justify-between gap-10 border-b border-gray-200 pb-8 dark:border-slate-700 md:flex-row">
        <div className="md:max-w-xl">
          <Link to="/" className="flex items-center gap-3">
            <img src={logo} alt="" className="size-10 rounded-full bg-white object-contain p-1 shadow-sm dark:bg-slate-800" />
            <div><p className="text-lg font-semibold">{site.identity.siteName}</p><p className="text-[9px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{site.doctor.name}</p></div>
          </Link>
          <p className="mt-6 text-sm leading-7 text-slate-500 dark:text-slate-300">{f.about}</p>{site.social.length > 0 && <ul className="mt-5 flex flex-wrap gap-2" aria-label="Social media">{site.social.map((l) => <li key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer" className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-purple-400 hover:text-purple-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-purple-300">{l.label || SOCIAL[l.platform]}</a></li>)}</ul>}
        </div>
        <div className="flex flex-1 items-start gap-16 md:justify-end">
          <div><h2 className="mb-5 font-semibold">Explore</h2><ul className="space-y-2">{NAV_LINKS.map(({ name, to }) => <li key={to}><Link to={to} className="text-sm transition hover:text-purple-600 dark:hover:text-purple-400">{name}</Link></li>)}</ul></div>
          <div><h2 className="mb-5 font-semibold">Get in touch</h2><div className="space-y-3 text-sm text-slate-500 dark:text-slate-300">{f.address && <p><MapPin className="mr-2 inline size-4" />{f.address}</p>}{f.phone && <p><Phone className="mr-2 inline size-4" /><a href={`tel:${f.phone.replace(/\s/g, "")}`}>{f.phone}</a></p>}{f.email && <p><Mail className="mr-2 inline size-4" /><a href={`mailto:${f.email}`}>{f.email}</a></p>}</div></div>
        </div>
      </div>
      <p className="pb-5 pt-4 text-center text-xs text-slate-500 dark:text-slate-400">{f.copyright || `© ${new Date().getFullYear()} ${site.identity.siteName} · ${site.doctor.name}. All rights reserved.`}</p>
    </footer>
  );
}
