import Link from "next/link";
import { localePath } from "@/lib/i18n";

export type DestinationChip = { href: string; label: string };

/** Cross-links between public hubs — uses the same chips as catalogue section toolbars. */
export function DestinationChips({ locale, links }: { locale: string; links: DestinationChip[] }) {
  if (!links.length) return null;
  return (
    <nav className="section-toolbar mb-2 flex flex-wrap items-center gap-2 text-sm" aria-label="Related destinations">
      {links.map((link) => (
        <Link key={link.href} className="section-filter-chip" href={localePath(locale, link.href)}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}