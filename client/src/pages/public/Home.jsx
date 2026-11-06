import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Activity, Bot, Check, Clock, HeartHandshake, MapPin, Phone, Quote, Radio, Scissors, ShieldCheck, Sparkles, Star, Stethoscope, Target } from "lucide-react";
import { btn } from "../../components/ui";
import { api, assetUrl } from "../../lib/api";
import Credentials from "../../components/Credentials";
import { useSite } from "../../context/SiteContext";
import MediaSlider from "../../components/media/MediaSlider";
import { DOCTOR as DOCTOR_DEFAULT } from "../../data/site";

const SPECIALTIES = [
  { icon: Stethoscope, title: "General Surgery", text: "Comprehensive surgical care for abdominal, hernia and soft-tissue conditions.", detail: "General surgery covers a broad range of planned and urgent procedures. Dr. Zarin focuses on careful diagnosis, clear explanation of options, precise technique and structured follow-up." },
  { icon: Scissors, title: "Laparoscopic Surgery", text: "Minimally invasive keyhole techniques designed for smaller scars and recovery.", detail: "Laparoscopic procedures use small incisions and a camera-assisted approach when clinically appropriate. The aim is to reduce surgical trauma while maintaining safe, effective treatment." },
  { icon: Activity, title: "Bariatric Surgery", text: "Personalized weight-loss surgery focused on long-term health outcomes.", detail: "Bariatric surgery is considered for eligible patients after a full assessment. Care includes discussion of procedure options, preparation, nutrition and long-term follow-up." },
  { icon: Bot, title: "Robotic Surgery", text: "Advanced robotic assistance for precision and control in selected procedures.", detail: "Robotic-assisted surgery can provide enhanced visualization and instrument control in selected operations. The technology is used when it offers a meaningful benefit for the individual patient." },
];
const PRINCIPLES = [
  { icon: Target, title: "Precision", text: "Every procedure is planned in detail and executed with exacting surgical technique." },
  { icon: HeartHandshake, title: "Compassion", text: "Patients are informed, heard and supported at every stage of their care." },
  { icon: Sparkles, title: "Innovation", text: "Modern minimally-invasive and robotic methods, chosen when they genuinely benefit the patient." },
];

const Eyebrow = ({ children }) => <p className="text-xs font-semibold uppercase tracking-[.2em] text-purple-700 dark:text-purple-300">{children}</p>;
const Section = ({ id, tone, children }) => (
  <section id={id} className={`scroll-mt-20 px-4 py-20 sm:px-6 lg:px-8 lg:py-24 ${tone === "alt" ? "border-y border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-gray-900/40" : ""}`}>
    <div className="mx-auto max-w-7xl">{children}</div>
  </section>
);
const Heading = ({ eyebrow, title, text }) => (
  <div className="mx-auto max-w-2xl text-center">
    <Eyebrow>{eyebrow}</Eyebrow>
    <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
    {text && <p className="theme-muted mt-3">{text}</p>}
  </div>
);

function Hero() {
  const { site } = useSite(); const h = site.hero, dr = site.doctor;
  const photo = assetUrl(h.photoUrl || dr.photoUrl) || DOCTOR_DEFAULT.photo;
  const linkTo = (to, className, children) => (/^https:/.test(to) ? <a href={to} className={className} rel="noopener noreferrer">{children}</a> : <Link to={to || "/"} className={className}>{children}</Link>);
  return (
    <section aria-labelledby="hero-title" className="relative bg-[url('/light-hero-gradient.svg')] bg-cover bg-top bg-no-repeat px-4 pb-16 pt-28 sm:px-6 lg:px-8 lg:pb-24 lg:pt-36 dark:bg-[url('/dark-hero-gradient.svg')]">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.1fr_.9fr] lg:gap-16">
        <div className="text-center lg:text-left">
          {h.badge && <p className="anim-rise inline-flex items-center gap-2 rounded-full border border-purple-200 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-purple-700 backdrop-blur dark:border-purple-500/30 dark:bg-purple-500/10 dark:text-purple-200"><span aria-hidden className="size-1.5 rounded-full bg-cyan-500" />{h.badge}</p>}
          <h1 id="hero-title" style={{ "--d": "80ms" }} className="anim-rise mt-5 text-[1.875rem] font-semibold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.5rem] dark:text-white">{h.headline1}{h.headline2 && <span className="block bg-gradient-to-r from-purple-700 to-purple-500 bg-clip-text text-transparent dark:from-purple-300 dark:to-purple-200">{h.headline2}</span>}</h1>
          {h.text && <p style={{ "--d": "160ms" }} className="anim-rise mx-auto mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg lg:mx-0 dark:text-slate-300">{h.text}</p>}
          <div style={{ "--d": "240ms" }} className="anim-rise mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
            {h.primaryLabel && linkTo(h.primaryLink, btn("primary", "lg"), <>{h.primaryLabel} <ArrowRight size={18} /></>)}
            {h.secondaryLabel && linkTo(h.secondaryLink, btn("outline", "lg"), h.secondaryLabel)}
          </div>
          <ul style={{ "--d": "320ms" }} className="anim-rise mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-slate-600 lg:justify-start dark:text-slate-300">
            {site.credentials.slice(0, 3).map((c) => <li key={c.label} className="inline-flex items-center gap-2"><Check size={16} className="text-cyan-600 dark:text-cyan-400" />{c.label}</li>)}
          </ul>
        </div>

        {/* Portrait is never overlaid: identity and statistics sit in a separate card below it */}
        <figure style={{ "--d": "200ms" }} className="anim-rise mx-auto w-full max-w-md">
          <div className="relative mx-auto aspect-square w-full max-w-[420px]">
            <div aria-hidden className="absolute inset-0 -z-10 m-auto size-[96%] rounded-full bg-gradient-to-br from-purple-200/70 to-cyan-200/60 blur-2xl dark:from-purple-500/20 dark:to-cyan-400/10" />
            <div className="size-full overflow-hidden rounded-full shadow-2xl ring-4 ring-white dark:ring-slate-800"><img src={photo} alt={`${dr.name}, surgeon`} width="447" height="447" fetchPriority="high" className="size-full object-cover object-top" /></div>
          </div>
          <figcaption className="mt-6 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/80">
            <p className="text-base font-semibold text-slate-900 dark:text-white">{dr.name}</p>
            <p className="theme-muted text-sm">{dr.title}{dr.subtitle ? ` · ${dr.subtitle}` : ""}</p>
            {site.stats.length > 0 && <dl className="mt-4 grid divide-x divide-slate-200 border-t border-slate-200 pt-4 text-center dark:divide-slate-700 dark:border-slate-700" style={{ gridTemplateColumns: `repeat(${site.stats.length}, minmax(0, 1fr))` }}>
              {site.stats.map((x) => <div key={x.label} className="px-2"><dt className="sr-only">{x.label}</dt><dd className="text-xl font-semibold text-purple-700 dark:text-purple-300">{x.value}</dd><dd className="theme-muted mt-0.5 text-[11px] uppercase tracking-wide">{x.label}</dd></div>)}
            </dl>}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

function FeaturedMedia() {
  const [items, setItems] = useState(null);
  useEffect(() => { api("/slider").then(setItems).catch(() => setItems([])); }, []);
  if (!items?.length) return null;                       // nothing published: no empty placeholder
  return <section id="media" aria-label="Featured media" className="scroll-mt-20 px-4 pb-4 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl"><MediaSlider items={items} /></div></section>;
}

function Specialties() {
  const [i, setI] = useState(0);
  const s = SPECIALTIES[i];
  return (
    <Section id="specialties" tone="alt">
      <Heading eyebrow="Specialties" title="Advanced care, built around the patient" text="Select a specialty to read how it is approached." />
      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div role="tablist" aria-label="Specialties" className="grid gap-3">
          {SPECIALTIES.map((x, n) => (
            <button key={x.title} role="tab" aria-selected={i === n} onClick={() => setI(n)} className={`flex items-start gap-4 rounded-xl border p-4 text-left transition duration-200 ${i === n ? "border-purple-400 bg-white shadow-md dark:border-purple-500/60 dark:bg-slate-900" : "border-slate-200 bg-white/60 hover:border-purple-300 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-purple-700"}`}>
              <span className={`grid size-11 shrink-0 place-items-center rounded-lg transition ${i === n ? "bg-purple-600 text-white" : "bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300"}`}><x.icon size={22} strokeWidth={1.6} /></span>
              <span><span className="block font-semibold text-slate-900 dark:text-white">{x.title}</span><span className="theme-muted mt-0.5 block text-sm">{x.text}</span></span>
            </button>
          ))}
        </div>
        <div role="tabpanel" key={s.title} className="anim-rise flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-slate-900/70">
          <div>
            <span className="grid size-14 place-items-center rounded-xl bg-purple-600 text-white"><s.icon size={28} strokeWidth={1.5} /></span>
            <h3 className="mt-5 text-2xl font-semibold text-slate-900 dark:text-white">{s.title}</h3>
            <p className="theme-muted mt-3 leading-7">{s.detail}</p>
          </div>
          <Link to="/availability" className={`${btn("secondary")} mt-8 self-start`}>See centers and availability <ArrowRight size={16} /></Link>
        </div>
      </div>
    </Section>
  );
}

function Services() {
  const { site } = useSite();
  return (
    <Section id="services">
      <Heading eyebrow="Services" title="From first consultation to recovery" />
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {site.services.map((s, n) => (
          <li key={s.title} className="rounded-xl border border-slate-200 p-5 dark:border-slate-800">
            <span className="text-sm font-semibold text-purple-700 dark:text-purple-300">0{n + 1}</span>
            <h3 className="mt-2 font-semibold text-slate-900 dark:text-white">{s.title}</h3>
            <p className="theme-muted mt-1.5 text-sm leading-6">{s.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Centers() {
  const [state, setState] = useState({ loading: true, items: [] });
  useEffect(() => { api("/centers").then((items) => setState({ loading: false, items })).catch(() => setState({ loading: false, items: [] })); }, []);
  return (
    <Section id="centers" tone="alt">
      <Heading eyebrow="Medical centers" title="Where Dr. Zarin consults" />
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {state.loading ? [0, 1].map((k) => <div key={k} className="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />)
          : state.items.length === 0 ? <p className="theme-muted md:col-span-2 rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">No centers are currently listed.</p>
          : state.items.map((c) => (
            <article key={c.id} className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{c.name}</h3>
              <p className="theme-muted mt-3 flex gap-2 text-sm"><MapPin size={16} className="mt-0.5 shrink-0" />{c.address}</p>
              {c.phone && <p className="theme-muted mt-2 flex gap-2 text-sm"><Phone size={16} className="mt-0.5 shrink-0" /><a href={`tel:${c.phone}`} className="hover:text-purple-700 dark:hover:text-purple-300">{c.phone}</a></p>}
              <Link to="/availability" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-purple-700 hover:underline dark:text-purple-300">Schedule and map <ArrowRight size={14} /></Link>
            </article>
          ))}
      </div>
    </Section>
  );
}

function Testimonials() {
  const [items, setItems] = useState(null);
  useEffect(() => { api("/testimonials").then((d) => setItems(d.slice(0, 3))).catch(() => setItems([])); }, []);
  return (
    <Section id="testimonials">
      <Heading eyebrow="Patient experience" title="What patients say" />
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {items === null ? [0, 1, 2].map((k) => <div key={k} className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />)
          : items.length === 0 ? <p className="theme-muted md:col-span-3 rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">Patient reviews will appear here once approved.</p>
          : items.map((t) => (
            <figure key={t.id} className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70">
              <Quote size={20} className="text-purple-600 dark:text-purple-300" />
              <blockquote className="mt-3 line-clamp-5 leading-7 text-slate-700 dark:text-slate-200">{t.comment}</blockquote>
              <figcaption className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</span>
                <span role="img" aria-label={`${t.rating} out of 5 stars`} className="flex text-amber-500 dark:text-amber-400">{Array.from({ length: 5 }, (_, k) => <Star key={k} size={14} fill={k < t.rating ? "currentColor" : "none"} />)}</span>
              </figcaption>
            </figure>
          ))}
      </div>
      <p className="mt-8 text-center"><Link to="/testimonials" className="inline-flex items-center gap-1.5 text-sm font-medium text-purple-700 hover:underline dark:text-purple-300">Read all patient stories <ArrowRight size={14} /></Link></p>
    </Section>
  );
}

const PRINCIPLES_SECTION = (
  <Section id="principles" tone="alt">
    <Heading eyebrow="Guiding principles" title="What every patient can expect" />
    <ul className="mt-10 grid gap-5 md:grid-cols-3">
      {PRINCIPLES.map((p) => (
        <li key={p.title} className="rounded-2xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="grid size-12 place-items-center rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300"><p.icon size={24} strokeWidth={1.5} /></span>
          <h3 className="mt-5 text-lg font-semibold text-slate-900 dark:text-white">{p.title}</h3>
          <p className="theme-muted mt-2 text-sm leading-6">{p.text}</p>
        </li>
      ))}
    </ul>
  </Section>
);

export default function Home() {
  const { site } = useSite();
  const parts = {
    slider: <FeaturedMedia key="slider" />,
    credentials: <Section key="credentials" id="credentials"><Heading eyebrow="Qualifications" title="Training and positions" /><div className="mt-10"><Credentials /></div></Section>,
    specialties: <Specialties key="specialties" />,
    services: <Services key="services" />,
    principles: <div key="principles">{PRINCIPLES_SECTION}</div>,
    centers: <Centers key="centers" />,
    testimonials: <Testimonials key="testimonials" />,
    live: (
      <Section key="live" id="live" tone="alt">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300"><Radio size={22} /></span>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Live sessions and patient education</h2>
          <p className="theme-muted">Health-education sessions announced by the doctor are listed here.</p>
          <Link to="/live" className={btn("outline")}>View live sessions</Link>
        </div>
      </Section>
    ),
    contact: (
      <Section key="contact" id="contact">
        <div className="mx-auto max-w-2xl text-center">
          <ShieldCheck className="mx-auto text-purple-600 dark:text-purple-300" size={28} />
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">Questions about your care?</h2>
          <p className="theme-muted mt-3">Review center timings, or contact the clinic team directly.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row"><Link to="/availability" className={btn("primary", "lg")}><Clock size={18} /> Centers and timings</Link><Link to="/contact" className={btn("outline", "lg")}>Contact clinic</Link></div>
        </div>
      </Section>
    ),
  };
  return (
    <main className="overflow-x-clip">
      <Hero />
      {site.sections.order.filter((k) => site.sections.visible[k] !== false).map((k) => parts[k])}
    </main>
  );
}
