import { t } from "@/lib/i18n";
import { FOUNDER_ATTRIBUTION } from "@/lib/founder-attribution";
import { PageIntro, Prose } from "@/components/chrome";

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <div>
      <PageIntro locale={locale} kicker={t(locale, "positioning")} title={t(locale, "about")} />
      <p className="mt-4 max-w-3xl text-base font-semibold text-[#101827] dark:text-cloud" data-testid="founder-attribution">
        {FOUNDER_ATTRIBUTION}
      </p>
      <Prose text={t(locale, "about.body")} />
      <p className="mt-6 max-w-3xl text-sm text-muted">{t(locale, "footer.notOfficial")}</p>
    </div>
  );
}
