import Link from "next/link";
import { redirect } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { Notice, PageIntro, button } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { currentUser } from "@/server/session";
import { listMySubmissions, type SubmissionLifecycle } from "@/server/submissions";
import { logPageView } from "@/server/store";

export const metadata = { robots: { index: false, follow: false } };

const LIFECYCLE_HINT: Record<SubmissionLifecycle, string> = {
  DRAFT: "Saved privately. Submit it for review when ready.",
  SUBMITTED: "Received. Waiting for an authorised reviewer.",
  UNDER_REVIEW: "An editor is reviewing this item.",
  NEEDS_CHANGES: "Corrections were requested. Edit and resubmit.",
  APPROVED: "Approved. Publishing may follow according to desk policy.",
  PUBLISHED: "Live on the public website.",
  REJECTED: "Not published. See the review note when provided.",
  WITHDRAWN: "Withdrawn by the contributor.",
  ARCHIVED: "No longer active in public catalogues.",
};

function toneFor(lifecycle: SubmissionLifecycle): "accent" | "brand" | "warn" | "neutral" | "champagne" {
  if (lifecycle === "PUBLISHED" || lifecycle === "APPROVED") return "accent";
  if (lifecycle === "REJECTED" || lifecycle === "NEEDS_CHANGES") return "warn";
  if (lifecycle === "UNDER_REVIEW" || lifecycle === "SUBMITTED") return "champagne";
  if (lifecycle === "DRAFT") return "neutral";
  return "brand";
}

export default async function MySubmissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect(localePath(locale, "/auth/sign-in?next=/my/submissions"));
  logPageView("/my/submissions", user.id);
  const rows = listMySubmissions(user.id);
  const notice =
    query.notice === "submitted"
      ? "Submission received. Status updates appear on this page after review."
      : query.notice === "claim-submitted"
        ? "Business claim received. Ownership does not change until an authorised reviewer approves the evidence."
        : query.notice === "draft-saved"
          ? "Draft saved. It is not public until you submit it for review and it is published."
          : query.notice;

  return (
    <div className="surface-dashboard space-y-6 p-4 md:p-6">
      <PageIntro
        locale={locale}
        kicker={t(locale, "hub.mine")}
        title="My submissions"
        summary="Track every contribution you own across news, community, events, jobs, businesses, property, marketplace and claims. Statuses are enforced on the server."
      />
      <Notice error={query.error} notice={notice} />

      <div className="flex flex-wrap gap-2">
        <Link className={button} href={localePath(locale, "/submit")}>
          Submission centre
        </Link>
        <Link className="rounded-full border px-3 py-1 text-sm" href={localePath(locale, "/account/listings")}>
          Listings
        </Link>
        <Link className="rounded-full border px-3 py-1 text-sm" href={localePath(locale, "/my")}>
          {t(locale, "hub.mine")}
        </Link>
      </div>

      <SectionHeading
        title={`${rows.length} tracked item${rows.length === 1 ? "" : "s"}`}
        as="h2"
        summary="DRAFT → SUBMITTED → UNDER_REVIEW → NEEDS_CHANGES → APPROVED → PUBLISHED. Rejected, withdrawn and archived states are also recorded."
      />

      {rows.length ? (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={`${row.kind}-${row.id}`} className="glass-card space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-serif text-xl">{row.title}</p>
                  <p className="text-sm text-muted">
                    {row.kind} · updated {row.updatedAt.slice(0, 19).replace("T", " ")}
                  </p>
                </div>
                <StatusPill tone={toneFor(row.lifecycle)}>{row.lifecycle}</StatusPill>
              </div>
              <p className="text-sm text-muted">{LIFECYCLE_HINT[row.lifecycle]}</p>
              {row.note ? <p className="text-sm">Note: {row.note}</p> : null}
              <div className="flex flex-wrap gap-3 text-sm">
                {row.publicHref ? (
                  <Link className="font-semibold text-emerald" href={localePath(locale, row.publicHref)}>
                    View public page
                  </Link>
                ) : null}
                {row.href && row.href !== "/my/submissions" ? (
                  <Link className="font-semibold" href={localePath(locale, row.href)}>
                    Open record
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          locale={locale}
          title="Nothing submitted yet"
          hint="Use the submission centre to send news tips, events, businesses, jobs, property or marketplace listings for review."
          createHref="/submit"
          createLabel="Open submission centre"
        />
      )}
    </div>
  );
}
