import { redirect } from "next/navigation";

/** Permanent compatibility shim — prefer next.config redirects; keep for App Router safety. */
export default async function LegacyK53Redirect({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}/learners-licence`);
}
