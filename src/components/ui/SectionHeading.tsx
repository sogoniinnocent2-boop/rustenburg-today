export type SectionHeadingProps = {
  kicker?: string;
  title: string;
  summary?: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
  titleClassName?: string;
};

/** Editorial section title block — same rhythm as `PageIntro` without the glass card. */
export function SectionHeading({
  kicker,
  title,
  summary,
  as: Tag = "h2",
  className = "",
  titleClassName = "",
}: SectionHeadingProps) {
  const titleSize =
    Tag === "h1"
      ? "font-serif text-4xl leading-tight md:text-5xl"
      : Tag === "h3"
        ? "font-serif text-2xl leading-snug"
        : "font-serif text-3xl leading-tight md:text-4xl";

  return (
    <header className={`reveal ${className}`.trim()}>
      {kicker ? (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald">{kicker}</p>
      ) : null}
      <Tag className={`mt-2 text-forest dark:text-cloud ${titleSize} ${titleClassName}`.trim()}>{title}</Tag>
      {summary ? <p className="mt-3 max-w-2xl text-lg text-muted">{summary}</p> : null}
    </header>
  );
}
