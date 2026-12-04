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

/** Shared empty catalogue pattern — honest premium editorial panel. */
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
    <div className={`empty-editorial reveal ${className}`.trim()}>
      <div className="empty-editorial-accent" aria-hidden="true" />
      <p className="empty-editorial-kicker">{t(locale, "empty.kicker")}</p>
      <p className="empty-editorial-title">{title ?? t(locale, "empty")}</p>
      <p className="empty-editorial-hint">{hint ?? t(locale, "empty.hint")}</p>
      {children}
      {createHref ? (
        <Link
          className="empty-editorial-cta press"
          href={localePath(locale, createHref)}
        >
          {createLabel || t(locale, "create")}
        </Link>
      ) : null}
    </div>
  );
}
