export type StatusPillTone = "neutral" | "brand" | "accent" | "champagne" | "warn";

const toneClass: Record<StatusPillTone, string> = {
  neutral: "bg-white/80 text-forest dark:bg-white/10 dark:text-cloud",
  brand: "bg-forest text-cloud",
  accent: "bg-emerald text-white",
  champagne: "border border-champagne/40 bg-champagne/15 text-forest dark:text-cloud",
  warn: "border border-[color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color-mix(in_srgb,var(--warn)_12%,transparent)] text-forest dark:text-cloud",
};

export type StatusPillProps = {
  children: React.ReactNode;
  tone?: StatusPillTone;
  className?: string;
};

/** Compact label chip aligned with StoryCard / nav pill styling. */
export function StatusPill({ children, tone = "neutral", className = "" }: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold uppercase tracking-wide ${toneClass[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}