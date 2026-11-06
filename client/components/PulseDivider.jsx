export default function PulseDivider({ label, align = "center" }) {
  const justify = align === "left" ? "justify-start" : align === "right" ? "justify-end" : "justify-center";
  return (
    <div className={`flex items-center gap-3 ${justify}`}>
      <span aria-hidden className="h-px w-8 bg-slate-300 sm:w-14 dark:bg-white/20" />
      <svg aria-hidden width="46" height="16" viewBox="0 0 46 16" fill="none" className="text-cyan-600 dark:text-cyan-300">
        <path d="M0 8H13L17 2.5L23.5 14L27.5 8H46" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label && <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.22em] text-cyan-700 dark:text-cyan-300">{label}</span>}
      <span aria-hidden className="h-px w-8 bg-slate-300 sm:w-14 dark:bg-white/20" />
    </div>
  );
}
