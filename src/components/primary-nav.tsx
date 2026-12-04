"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { localePath, t, type Locale, type MessageKey } from "@/lib/i18n";
import { megaMenuGroups } from "@/lib/divisions";

const primaryNav: Array<[string, MessageKey]> = [
  ["/", "nav.home"],
  ["/news", "nav.news"],
  ["/events", "nav.events"],
  ["/map", "nav.explore"],
  ["/business", "nav.business"],
  ["/marketplace", "nav.marketplace"],
  ["/opportunities", "nav.opportunities"],
];

const actionNav: Array<[string, MessageKey, string]> = [
  ["/tickets", "nav.tickets", "tickets"],
  ["/property", "nav.property", "property"],
];

function isCurrent(rest: string, href: string) {
  return href === "/" ? rest === "/" : rest === href || rest.startsWith(`${href}/`);
}

export function MobileDock({ locale, signedIn }: { locale: Locale; signedIn: boolean }) {
  const path = usePathname() || `/${locale}`;
  const rest = path.replace(/^\/(en|tn|af)/, "") || "/";
  const items: Array<[string, MessageKey]> = [
    ["/", "nav.home"],
    ["/news", "nav.news"],
    ["/opportunities", "nav.opportunities"],
    ["/saved", "nav.saved"],
    [signedIn ? "/account" : "/auth/sign-in", "nav.profile"],
  ];
  return (
    <nav className="dock" aria-label={t(locale, "menu")} lang={locale}>
      {items.map(([href, label]) => {
        const current = href === "/" ? rest === "/" : rest === href || rest.startsWith(`${href}/`);
        return <Link key={label} href={localePath(locale, href)} aria-current={current ? "page" : undefined}>{t(locale, label)}</Link>;
      })}
    </nav>
  );
}

export function PrimaryNav({ locale, trackerHref }: { locale: Locale; trackerHref: string }) {
  const path = usePathname() || `/${locale}`;
  const rest = path.replace(/^\/(en|tn|af)/, "") || "/";
  return (
    <nav aria-label={t(locale, "menu")} className="bar-nav" lang={locale}>
      <div className="nav-rail">
        {primaryNav.map(([href, label]) => (
          <Link key={href} className="nav-pill bar-link" href={localePath(locale, href)} aria-current={isCurrent(rest, href) ? "page" : undefined}>{t(locale, label)}</Link>
        ))}
      </div>
      <div className="nav-actions">
      <Link className="tracker-chip" href={trackerHref}>{t(locale, "nav.safetrack")}</Link>
      {actionNav.map(([href, label, action]) => (
        <Link key={href} className={`nav-pill bar-action bar-action-${action}`} href={localePath(locale, href)} aria-current={isCurrent(rest, href) ? "page" : undefined}>{t(locale, label)}</Link>
      ))}
      <details className="nav-drop nav-drop-end">
        <summary className="nav-pill bar-link">{t(locale, "nav.more")}</summary>
        <div className="nav-drop-panel nav-mega-panel glass-card text-graphite dark:text-cloud" role="navigation" aria-label={t(locale, "nav.more")}>
          {megaMenuGroups.map((group) => (
            <div key={group.id} className="nav-mega-col">
              <p className="nav-mega-title">{t(locale, group.labelKey)}</p>
              <ul className="nav-mega-links">
                {group.links.map((link) => {
                  const href = localePath(locale, link.href);
                  const current = isCurrent(rest, link.href);
                  return (
                    <li key={link.href}>
                      <Link className="nav-link" href={href} aria-current={current ? "page" : undefined}>{t(locale, link.labelKey)}</Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </details>
      </div>
    </nav>
  );
}