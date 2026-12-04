import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { Field, HiddenLocale, Notice, button, control } from "@/components/chrome";
import { AnimatedBrandLogo } from "@/components/animated-brand-logo";
import { PasswordField } from "@/components/password-field";
import { forgotAction, resetAction, signInAction, signUpAction, verifyAction } from "@/server/actions";
import { safeReturn } from "@/lib/safe-return";
import { appleConfigured } from "@/server/apple";
import { facebookConfigured } from "@/server/facebook";
import { googleConfigured } from "@/server/google";

const pages = new Set(["sign-in", "sign-up", "verify", "forgot", "reset"]);

export const metadata = { robots: { index: false, follow: false } };

export default async function AuthPage({ params, searchParams }: { params: Promise<{ locale: string; action: string }>; searchParams: Promise<{ error?: string; notice?: string; token?: string; dev?: string; next?: string }> }) {
  const { locale, action } = await params;
  const query = await searchParams;
  if (!pages.has(action)) notFound();

  const heading =
    action === "sign-in" ? t(locale, "auth.welcomeBack")
      : action === "sign-up" ? t(locale, "auth.createTitle")
        : action === "forgot" ? t(locale, "forgot")
          : action === "reset" ? t(locale, "reset")
            : t(locale, "verify");

  const summary =
    action === "forgot" ? t(locale, "auth.forgotBlurb")
      : action === "reset" ? t(locale, "auth.resetBlurb")
        : action === "verify" ? t(locale, "auth.verifyBlurb")
          : t(locale, "auth.blurb");

  return (
    <div className="rt-auth-page">
      <div className="rt-auth-card">
        <div className="rt-auth-brand">
          <AnimatedBrandLogo size="hero" />
          <p className="rt-auth-kicker">{t(locale, "brand")}</p>
        </div>

        <header className="rt-auth-header">
          <h1>{heading}</h1>
          <p>{summary}</p>
        </header>

        <Notice error={query.error} notice={query.notice} />
        {query.dev ? <p className="mb-4 text-sm text-[#1F6B4A]">{t(locale, "dev.mail")}</p> : null}

        {action === "sign-in" || action === "sign-up" ? <ProviderRow locale={locale} /> : null}

        {action === "sign-in" ? (
          <form action={signInAction} className="rt-auth-form">
            <HiddenLocale locale={locale} />
            {safeReturn(locale, query.next || "") ? <input type="hidden" name="next" value={safeReturn(locale, query.next || "") || ""} /> : null}
            <Field label={t(locale, "email")}>
              <input name="email" type="email" autoComplete="username" required className={`${control} rt-auth-input`} />
            </Field>
            <PasswordField
              label={t(locale, "password")}
              autoComplete="current-password"
              showLabel={t(locale, "auth.showPassword")}
              hideLabel={t(locale, "auth.hidePassword")}
            />
            <div className="rt-auth-row">
              <Link href={localePath(locale, "/auth/forgot")} className="rt-auth-link">{t(locale, "forgot")}</Link>
            </div>
            <button className={`${button} rt-auth-submit`}>{t(locale, "signIn")}</button>
            <p className="rt-auth-switch">
              {t(locale, "auth.noAccount")}{" "}
              <Link href={localePath(locale, "/auth/sign-up")} className="rt-auth-link-strong">{t(locale, "register")}</Link>
            </p>
          </form>
        ) : null}

        {action === "sign-up" ? (
          <form action={signUpAction} className="rt-auth-form">
            <HiddenLocale locale={locale} />
            {safeReturn(locale, query.next || "") ? <input type="hidden" name="next" value={safeReturn(locale, query.next || "") || ""} /> : null}
            <Field label={t(locale, "name")}>
              <input name="displayName" required autoComplete="name" className={`${control} rt-auth-input`} />
            </Field>
            <Field label={t(locale, "email")}>
              <input name="email" type="email" required autoComplete="email" className={`${control} rt-auth-input`} />
            </Field>
            <PasswordField
              label={t(locale, "password")}
              autoComplete="new-password"
              showLabel={t(locale, "auth.showPassword")}
              hideLabel={t(locale, "auth.hidePassword")}
            />
            <Field label={t(locale, "dob")}>
              <input name="dateOfBirth" type="date" required className={`${control} rt-auth-input`} />
            </Field>
            <label className="rt-auth-check">
              <input type="checkbox" name="terms" value="yes" required />
              <span>{t(locale, "consent.terms")}</span>
            </label>
            <label className="rt-auth-check">
              <input type="checkbox" name="guardian" value="yes" />
              <span>{t(locale, "consent.guardian")}</span>
            </label>
            <button className={`${button} rt-auth-submit`}>{t(locale, "register")}</button>
            <p className="rt-auth-switch">
              {t(locale, "auth.hasAccount")}{" "}
              <Link href={localePath(locale, "/auth/sign-in")} className="rt-auth-link-strong">{t(locale, "signIn")}</Link>
            </p>
          </form>
        ) : null}

        {action === "verify" ? (
          <form action={verifyAction} className="rt-auth-form">
            <HiddenLocale locale={locale} />
            {safeReturn(locale, query.next || "") ? <input type="hidden" name="next" value={safeReturn(locale, query.next || "") || ""} /> : null}
            <Field label="Token">
              <input name="token" defaultValue={query.token} required className={`${control} rt-auth-input`} />
            </Field>
            <button className={`${button} rt-auth-submit`}>{t(locale, "verify")}</button>
          </form>
        ) : null}

        {action === "forgot" ? (
          <form action={forgotAction} className="rt-auth-form">
            <HiddenLocale locale={locale} />
            <Field label={t(locale, "email")}>
              <input name="email" type="email" required autoComplete="email" className={`${control} rt-auth-input`} />
            </Field>
            <button className={`${button} rt-auth-submit`}>{t(locale, "send")}</button>
            <p className="rt-auth-switch">
              <Link href={localePath(locale, "/auth/sign-in")} className="rt-auth-link-strong">{t(locale, "signIn")}</Link>
            </p>
          </form>
        ) : null}

        {action === "reset" ? (
          <form action={resetAction} className="rt-auth-form">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="token" value={query.token || ""} />
            <PasswordField
              label={t(locale, "password")}
              autoComplete="new-password"
              showLabel={t(locale, "auth.showPassword")}
              hideLabel={t(locale, "auth.hidePassword")}
            />
            <button className={`${button} rt-auth-submit`}>{t(locale, "save")}</button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

function ProviderRow({ locale }: { locale: string }) {
  const google = googleConfigured();
  const apple = appleConfigured();
  const facebook = facebookConfigured();
  if (!google && !apple && !facebook) {
    return (
      <div className="rt-auth-divider" role="separator">
        <span>{t(locale, "auth.continueEmail")}</span>
      </div>
    );
  }
  return (
    <div className="rt-auth-providers">
      {google ? <ProviderLink href={`/api/auth/google?locale=${locale}`} label={t(locale, "google.continue")} mark={<GoogleMark />} /> : null}
      {apple ? <ProviderLink href={`/api/auth/apple?locale=${locale}`} label={t(locale, "apple.continue")} mark={<AppleMark />} /> : null}
      {facebook ? <ProviderLink href={`/api/auth/facebook?locale=${locale}`} label={t(locale, "facebook.continue")} mark={<FacebookMark />} /> : null}
      <div className="rt-auth-divider" role="separator">
        <span>{t(locale, "auth.continueEmail")}</span>
      </div>
    </div>
  );
}

function ProviderLink({ href, label, mark }: { href: string; label: string; mark: ReactNode }) {
  return (
    <a className="rt-provider-btn" href={href}>
      <span className="rt-provider-icon">{mark}</span>
      <span>{label}</span>
    </a>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.3C29.3 35.1 26.8 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-1 2.9-3.1 5.2-5.9 6.5l6.3 5.3C37.4 41.3 44 36 44 24c0-1.3-.1-2.7-.4-3.5z" />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
      <path fill="currentColor" d="M13.2 9.5c0-2.2 1.8-3.3 1.9-3.4-1-1.5-2.7-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8s-1.8-.8-3-.8c-1.5 0-2.9.9-3.7 2.3-1.6 2.8-.4 6.9 1.1 9.2.8 1.1 1.7 2.3 2.9 2.3 1.1 0 1.6-.7 3-.7s1.8.7 3 .7 2-.1 2.9-2.2c.7-1 1.2-2 1.5-3.1-3.9-1.5-3.9-5.5 0-6.4zM11.1 3.2c.6-.8 1.1-1.8.9-2.9-1 .1-2.1.6-2.8 1.4-.6.7-1.1 1.8-.9 2.8 1 .1 2.1-.5 2.8-1.3z" />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#1877F2" d="M14.5 8.5V6.8c0-.7.5-1.1 1.2-1.1H17V3h-2.1C12.2 3 11 4.4 11 6.6v1.9H9v2.7h2V21h3.5v-9.8h2.3l.4-2.7h-2.7z" />
    </svg>
  );
}
