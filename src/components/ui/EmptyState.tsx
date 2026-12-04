import Link from "next/link";
import { localePath, t } from "@/lib/i18n";

export type EmptyStateProps = {
  locale: string;
  title?: string;
  hint?: string;
  createHref?: string;
  createLabel?: string;
  className?: string;
  children?: React.ReactNode;
};

/** Shared empty catalogue pattern — mirrors chrome `Empty` with optional overrides. */
export function EmptyState({
  locale,
  title,
  hint,
  createHref,
  createLabel,
  className = "",
  children,
}: EmptyStateProps) {
  return (
    <div className={`glass-card reveal px-6 py-12 text-center ${className}`.trim()}>
      <p className="font-serif text-2xl text-forest dark:text-cloud">{title ?? t(locale, "empty")}</p>
      <p className="mt-2 text-muted">{hint ?? t(locale, "empty.hint")}</p>
      {children}
      {createHref ? (
        <Link
          className="press mt-4 inline-block rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cloud"
          href={localePath(locale, createHref)}
        >
          {createLabel || t(locale, "create")}
        </Link>
      ) : null}
    </div>
  );
}
