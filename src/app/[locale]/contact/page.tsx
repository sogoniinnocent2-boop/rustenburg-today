import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { PageIntro, button } from "@/components/chrome";

/** Operator privacy mailbox already documented in .env.example (VAPID_SUBJECT). Do not invent phone or street addresses. */
const PRIVACY_MAIL = "privacy@rustenburg.today";

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageIntro locale={locale} title={t(locale, "contact")} summary={t(locale, "contact.blurb")} />
      <section className="space-y-3 rounded-2xl bg-white p-5 dark:bg-white/5">
        <h2 className="font-serif text-2xl">{t(locale, "contact.privacyHeading")}</h2>
        <p className="text-sm">{t(locale, "contact.privacyBody")}</p>
        <p className="text-sm">
          <a className="font-semibold text-[#1d4e89]" href={`mailto:${PRIVACY_MAIL}`}>
            {PRIVACY_MAIL}
          </a>
        </p>
        <a className={`${button} inline-flex`} href={`mailto:${PRIVACY_MAIL}?subject=${encodeURIComponent("Rustenburg Today privacy request")}`}>
          {t(locale, "contact.emailButton")}
        </a>
      </section>
      <section className="space-y-2 text-sm">
        <p>{t(locale, "contact.noPhone")}</p>
        <ul className="space-y-1">
          <li>
            <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/legal/privacy")}>
              {t(locale, "privacy")}
            </Link>
          </li>
          <li>
            <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/legal/terms")}>
              {t(locale, "terms")}
            </Link>
          </li>
          <li>
            <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/about")}>
              {t(locale, "about")}
            </Link>
          </li>
          <li>
            <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/ask")}>
              {t(locale, "ask.title")}
            </Link>
          </li>
          <li>
            <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/features")}>
              {t(locale, "footer.help")}
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}
