import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw } from "lucide-react";
import { Alert, Button, Card, Field, PageHeader, Spinner, Tabs, inputCls } from "../../components/ui";
import AssetField from "../../components/cms/AssetField";
import ListEditor from "../../components/cms/ListEditor";
import SocialEditor from "../../components/cms/SocialEditor";
import EnhanceButton from "../../components/EnhanceButton";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useSite } from "../../context/SiteContext";
import { api } from "../../lib/api";

const SECTION_NAMES = { slider: "Featured media slider", credentials: "Qualifications and positions", specialties: "Specialties", services: "Services", principles: "Guiding principles", centers: "Medical centers", testimonials: "Patient reviews", live: "Live sessions", contact: "Contact call to action" };

function Text({ label, value, onChange, area, max, hint, ai, context = "website" }) {
  return (
    <div>
      <Field label={label} hint={hint}>{area ? <textarea rows={area} value={value || ""} maxLength={max} onChange={(e) => onChange(e.target.value)} className={inputCls()} /> : <input value={value || ""} maxLength={max} onChange={(e) => onChange(e.target.value)} className={inputCls()} />}</Field>
      {ai && <EnhanceButton className="mt-2" text={value} context={context} onAccept={onChange} />}
    </div>
  );
}

export default function WebsiteContent() {
  const { reload } = useSite();
  const [d, setD] = useState(null); const [tab, setTab] = useState("identity"); const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [reset, setReset] = useState(null);
  const load = () => api("/staff/site").then((r) => setD(r)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (!d) return err ? <Alert>{err}</Alert> : <Spinner />;
  const s = d.settings, up = (g, patch) => setD({ ...d, settings: { ...d.settings, [g]: { ...d.settings[g], ...patch } } });
  const setList = (g, items) => setD({ ...d, settings: { ...d.settings, [g]: items } });
  const urls = (g, k) => (d.settings[g][k] ? `/api/files/${d.settings[g][k]}` : null);
  const save = async (g, body) => { setBusy(true); setErr(""); setMsg(""); try { await api(`/staff/site/${g}`, { method: "PUT", body }); setMsg("Saved. The public website now shows this content."); reload(); load(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const doReset = async () => { try { await api(`/staff/site/${reset}`, { method: "DELETE" }); setMsg("Restored the built-in text."); setReset(null); reload(); load(); } catch (e) { setErr(e.message); setReset(null); } };
  const foot = (g, body) => <div className="mt-5 flex flex-wrap items-center gap-2"><Button onClick={() => save(g, body ?? s[g])} loading={busy}>Save changes</Button>{d.customised.includes(g) && <Button variant="ghost" onClick={() => setReset(g)}><RotateCcw size={14} /> Restore default text</Button>}</div>;
  const sec = s.sections, moveSec = (i, dir) => { const o = [...sec.order]; [o[i], o[i + dir]] = [o[i + dir], o[i]]; up("sections", { order: o }); };

  return (
    <>
      <PageHeader title="Website content" subtitle="Edit what visitors see. Changes appear on the public website immediately; no code changes needed." />
      <Tabs tabs={[["identity", "Identity"], ["home", "Homepage"], ["doctor", "Doctor profile"], ["lists", "Qualifications and services"], ["about", "About page"], ["footer", "Footer and social"]]} value={tab} onChange={(t) => { setTab(t); setMsg(""); setErr(""); }} />
      <div className="mb-3"><Alert tone="green">{msg}</Alert><Alert>{err}</Alert></div>

      {tab === "identity" && (<div className="grid gap-5 lg:grid-cols-2">
        <Card><h2 className="mb-4 font-semibold">Website identity</h2><div className="space-y-4">
          <Text label="Website name" value={s.identity.siteName} onChange={(v) => up("identity", { siteName: v })} max={60} />
          <Text label="Tagline" value={s.identity.tagline} onChange={(v) => up("identity", { tagline: v })} max={120} />
          <Text label="Browser title" value={s.identity.metaTitle} onChange={(v) => up("identity", { metaTitle: v })} max={120} />
          <Text label="Search description" value={s.identity.metaDescription} onChange={(v) => up("identity", { metaDescription: v })} area={3} max={300} ai />
          <Field label="Brand color" hint="Used for buttons and accents"><div className="flex items-center gap-3"><input type="color" value={s.identity.brandColor} onChange={(e) => up("identity", { brandColor: e.target.value })} aria-label="Brand color" className="h-10 w-14 cursor-pointer rounded border border-slate-300 bg-transparent" /><input value={s.identity.brandColor} onChange={(e) => up("identity", { brandColor: e.target.value })} className={`${inputCls()} !w-32 font-mono`} /></div></Field>
        </div>{foot("identity")}</Card>
        <Card><h2 className="mb-4 font-semibold">Logo and icon</h2><div className="space-y-3">
          <AssetField label="Main logo" slot="logo" url={urls("identity", "logoFileId")} hint="Shown in the header and footer. Square works best." onChanged={() => { reload(); load(); }} />
          <AssetField label="Favicon" slot="favicon" url={urls("identity", "faviconFileId")} hint="Small icon on the browser tab (PNG, 64×64 or larger)." onChanged={() => { reload(); load(); }} />
        </div></Card></div>)}

      {tab === "home" && (<div className="grid gap-5 xl:grid-cols-2">
        <Card><h2 className="mb-4 font-semibold">Hero section</h2><div className="space-y-4">
          <Text label="Small badge" value={s.hero.badge} onChange={(v) => up("hero", { badge: v })} max={80} />
          <div className="grid gap-3 sm:grid-cols-2"><Text label="Headline (line 1)" value={s.hero.headline1} onChange={(v) => up("hero", { headline1: v })} max={80} /><Text label="Headline (line 2, highlighted)" value={s.hero.headline2} onChange={(v) => up("hero", { headline2: v })} max={80} /></div>
          <Text label="Introduction" value={s.hero.text} onChange={(v) => up("hero", { text: v })} area={4} max={500} ai />
          <div className="grid gap-3 sm:grid-cols-2"><Text label="Main button text" value={s.hero.primaryLabel} onChange={(v) => up("hero", { primaryLabel: v })} max={40} /><Text label="Main button link" value={s.hero.primaryLink} onChange={(v) => up("hero", { primaryLink: v })} hint="/about or https://…" /><Text label="Second button text" value={s.hero.secondaryLabel} onChange={(v) => up("hero", { secondaryLabel: v })} max={40} /><Text label="Second button link" value={s.hero.secondaryLink} onChange={(v) => up("hero", { secondaryLink: v })} /></div>
          <AssetField label="Main homepage photograph" slot="hero" url={urls("hero", "photoFileId")} hint="Replaces the portrait on the homepage." onChanged={() => { reload(); load(); }} />
        </div>{foot("hero")}</Card>
        <Card><h2 className="mb-1 font-semibold">Homepage sections</h2><p className="theme-muted mb-4 text-sm">Show or hide sections and change their order.</p>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">{sec.order.map((k, i) => (
            <li key={k} className="flex items-center gap-2 px-3 py-2.5"><label className="flex flex-1 items-center gap-2.5 text-sm"><input type="checkbox" checked={sec.visible[k] !== false} onChange={(e) => up("sections", { visible: { ...sec.visible, [k]: e.target.checked } })} className="size-4 accent-purple-600" />{SECTION_NAMES[k]}</label><Button variant="ghost" aria-label={`Move ${SECTION_NAMES[k]} up`} disabled={i === 0} onClick={() => moveSec(i, -1)}><ArrowUp size={15} /></Button><Button variant="ghost" aria-label={`Move ${SECTION_NAMES[k]} down`} disabled={i === sec.order.length - 1} onClick={() => moveSec(i, 1)}><ArrowDown size={15} /></Button></li>))}</ul>
          {foot("sections")}</Card></div>)}

      {tab === "doctor" && (<Card className="max-w-2xl"><h2 className="mb-4 font-semibold">Doctor profile</h2><div className="space-y-4">
        <Text label="Name and title" value={s.doctor.name} onChange={(v) => up("doctor", { name: v })} max={100} />
        <Text label="Specialty line" value={s.doctor.title} onChange={(v) => up("doctor", { title: v })} max={120} />
        <Text label="Additional line" value={s.doctor.subtitle} onChange={(v) => up("doctor", { subtitle: v })} max={120} />
        <AssetField label="Doctor's photograph" slot="doctor" url={urls("doctor", "photoFileId")} hint="Used in the homepage portrait and About page. Leave empty to use the built-in photo." onChanged={() => { reload(); load(); }} />
      </div>{foot("doctor")}</Card>)}

      {tab === "lists" && (<div className="grid gap-5 xl:grid-cols-2">
        <Card><h2 className="mb-3 font-semibold">Qualifications</h2><ListEditor items={s.credentials} onChange={(l) => setList("credentials", l)} fields={[{ key: "label", label: "Qualification" }, { key: "note", label: "Details" }]} blank={{ label: "", note: "" }} noun="qualification" addLabel="Add qualification" />{foot("credentials", { items: s.credentials })}</Card>
        <Card><h2 className="mb-3 font-semibold">Positions</h2><ListEditor items={s.positions} onChange={(l) => setList("positions", l)} fields={[{ key: "role", label: "Role" }, { key: "place", label: "Institution" }]} blank={{ role: "", place: "" }} max={12} noun="position" addLabel="Add position" />{foot("positions", { items: s.positions })}</Card>
        <Card><h2 className="mb-3 font-semibold">Statistics</h2><ListEditor items={s.stats} onChange={(l) => setList("stats", l)} fields={[{ key: "value", label: "Value (e.g. 19+)" }, { key: "label", label: "Label" }]} blank={{ value: "", label: "" }} max={6} noun="statistic" addLabel="Add statistic" />{foot("stats", { items: s.stats })}</Card>
        <Card><h2 className="mb-3 font-semibold">Services</h2><ListEditor items={s.services} onChange={(l) => setList("services", l)} fields={[{ key: "title", label: "Service" }, { key: "text", label: "Description", area: true, wide: true }]} blank={{ title: "", text: "" }} max={12} noun="service" addLabel="Add service" />{foot("services", { items: s.services })}</Card></div>)}

      {tab === "about" && (<Card className="max-w-3xl"><h2 className="mb-1 font-semibold">About page</h2><p className="theme-muted mb-4 text-sm">The introduction and sections below appear on the About page, above the existing timeline.</p><div className="space-y-4">
        <Text label="Introduction" value={s.about.intro} onChange={(v) => up("about", { intro: v })} area={5} max={4000} ai />
        <div><p className="mb-2 text-sm font-medium">Sections</p><ListEditor items={s.about.sections} onChange={(l) => up("about", { sections: l })} fields={[{ key: "heading", label: "Heading" }, { key: "text", label: "Text", area: true, wide: true }]} blank={{ heading: "", text: "" }} noun="section" addLabel="Add section" /></div>
      </div>{foot("about")}</Card>)}

      {tab === "footer" && (<div className="grid gap-5 xl:grid-cols-2">
        <Card><h2 className="mb-4 font-semibold">Footer</h2><div className="space-y-4">
          <Text label="About text" value={s.footer.about} onChange={(v) => up("footer", { about: v })} area={3} max={300} ai />
          <Text label="Address" value={s.footer.address} onChange={(v) => up("footer", { address: v })} max={160} />
          <div className="grid gap-3 sm:grid-cols-2"><Text label="Phone" value={s.footer.phone} onChange={(v) => up("footer", { phone: v })} max={40} /><Text label="Email" value={s.footer.email} onChange={(v) => up("footer", { email: v })} max={120} /></div>
          <Text label="Copyright line" value={s.footer.copyright} onChange={(v) => up("footer", { copyright: v })} max={120} hint="Leave empty for the default" />
        </div>{foot("footer")}</Card>
        <Card><h2 className="mb-1 font-semibold">Social media links</h2><p className="theme-muted mb-4 text-sm">Only links switched on are shown in the footer.</p><SocialEditor links={d.social} platforms={d.platforms} onChange={() => reload()} /></Card></div>)}

      <ConfirmDialog open={!!reset} title="Restore default text?" message="This group goes back to the built-in text. Uploaded images in this group are removed." confirmLabel="Restore" variant="primary" onConfirm={doReset} onCancel={() => setReset(null)} />
    </>
  );
}
