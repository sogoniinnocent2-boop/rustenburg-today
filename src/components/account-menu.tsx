"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { localePath, t, type Locale, LOCALES, type MessageKey } from "@/lib/i18n";
import { themeAction, signOutAction } from "@/server/actions";

export function AccountMenu({
  locale,
  path,
  rest,
  theme,
  signedIn,
  displayName,
}: {
  locale: Locale;
  path: string;
  rest: string;
  theme: string;
  signedIn: boolean;
  displayName?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="account-menu" ref={root}>
      <button
        type="button"
        className="nav-pill bar-link account-trigger max-w-[8.5rem] truncate bg-[#101827] font-semibold text-white"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        {signedIn && displayName ? displayName.split(" ")[0] : t(locale, "account")}
      </button>
      {open ? (
        <div id={menuId} role="menu" className="account-menu-panel glass-card text-graphite dark:text-cloud">
          {signedIn ? (
            <Link className="nav-link" role="menuitem" href={localePath(locale, "/account")} onClick={() => setOpen(false)}>{t(locale, "account")}</Link>
          ) : (
            <Link className="nav-link" role="menuitem" href={localePath(locale, "/auth/sign-in")} onClick={() => setOpen(false)}>{t(locale, "signIn")}</Link>
          )}
          {signedIn ? null : (
            <Link className="nav-link" role="menuitem" href={localePath(locale, "/auth/sign-up")} onClick={() => setOpen(false)}>{t(locale, "register")}</Link>
          )}
          {signedIn ? (
            <Link className="nav-link" role="menuitem" href={localePath(locale, "/safetrack")} onClick={() => setOpen(false)}>{t(locale, "nav.safetrack")}</Link>
          ) : null}
          {LOCALES.map((item) => (
            <Link
              key={item}
              className="nav-link"
              role="menuitem"
              href={`/${item}${rest}`}
              hrefLang={item}
              lang={item}
              onClick={() => setOpen(false)}
            >
              {t(locale, `lang.${item}` as MessageKey)}
            </Link>
          ))}
          <form action={themeAction}>
            <input type="hidden" name="return" value={path} />
            <input type="hidden" name="theme" value={theme} />
            <button className="nav-link w-full text-left" role="menuitem">{theme === "dark" ? t(locale, "theme.dark") : t(locale, "theme.light")}</button>
          </form>
          {signedIn ? (
            <form action={signOutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button className="nav-link w-full text-left" role="menuitem">{t(locale, "signOut")}</button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
