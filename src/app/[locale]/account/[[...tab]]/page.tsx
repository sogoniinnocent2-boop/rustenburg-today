import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { Field, HiddenLocale, Money, Notice, PageIntro, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/server/session";
import { PaymentGateNotice, PaystackPayForm } from "@/components/paystack-pay";
import { deleteAction, deskAction, exportAction, jobAlertAction, linkOAuthAction, messageAction, newsSubscribeAction, orderAction, passwordAction, profileAction, roleAction, signOutAction, cvAction, organisationAction, simpleAction, topicAction, unlinkOAuthAction, viewingRespondAction } from "@/server/actions";
import { appleConfigured } from "@/server/apple";
import { facebookConfigured } from "@/server/facebook";
import { googleConfigured } from "@/server/google";
import { listOAuthProviders } from "@/server/oauth";
import { listConversations, listMessages, listOwnedEnquiries, pointsBalance } from "@/server/engage";
import { followedStories, followedTopics, listNotifications, officialNewsSubscribed } from "@/server/alerts";
import { listApplications } from "@/server/city";
import { listRewardOffers } from "@/server/city";
import { campaignStats, listAdvertiserCampaigns } from "@/server/commerce";
import { manageableSections } from "@/server/departments";
import { all } from "@/server/db";
import { REQUEST_ONLY_ROLES } from "@/server/access";
import { sectionBySlug } from "@/lib/sections";
import { getMyPayoutBankProfile, listBeneficiaryPayoutObligations, listMyPayoutObligationsCsv, listUserPayments, payoutBalanceSummary } from "@/server/payments";
import { listJobAlerts, listOwnerViewingRequests } from "@/server/platform";

const tabs = ["overview", "profile", "messages", "notifications", "security", "privacy", "deletion", "listings", "applications", "orders", "seller", "billing", "events", "courses", "rewards", "advertisements", "alerts"];

export const metadata = { robots: { index: false, follow: false } };

export default async function AccountPage({ params, searchParams }: { params: Promise<{ locale: string; tab?: string[] }>; searchParams: Promise<{ error?: string; notice?: string; conversation?: string }> }) {
  const { locale, tab } = await params;
  const query = await searchParams;
  const active = tab?.[0] || "overview";
  if (!tabs.includes(active)) notFound();
  const user = await currentUser();
  if (!user) redirect(localePath(locale, "/auth/sign-in"));
  return (
    <div className="surface-dashboard account-shell p-4 md:p-6">
      <nav className="glass-card space-y-3 p-3 text-sm" aria-label="Account">
        {([["Identity", ["overview", "profile", "security", "privacy", "deletion"]], ["Your work", ["messages", "notifications", "listings", "applications", "orders", "seller", "billing", "events", "courses", "rewards", "advertisements", "alerts"]]] as const).map(([label, items]) => (
          <div key={label}>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
            {items.map((item) => <Link key={item} className={item === active ? "nav-link font-bold text-emerald" : "nav-link"} href={localePath(locale, `/account/${item === "overview" ? "" : item}`)} aria-current={item === active ? "page" : undefined}>{item}</Link>)}
          </div>
        ))}
        <form action={signOutAction}><HiddenLocale locale={locale} /><button className="nav-link w-full text-left text-muted">{t(locale, "signOut")}</button></form>
      </nav>
      <div className="space-y-4">
        <PageIntro locale={locale} kicker={t(locale, "hub.mine")} title={user.displayName} summary={`@${user.username} · ${active}`} />
        <Notice error={query.error} notice={query.notice === "verified" ? "Your email is confirmed. You can use the community, tickets, property and SafeTrack." : query.notice} />
        {active === "overview" ? <Overview locale={locale} userId={user.id} roles={user.roles} verified={user.emailVerified} /> : null}
        {active === "profile" ? <form action={profileAction} className="max-w-lg space-y-3"><HiddenLocale locale={locale} />{user.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-16 w-16 rounded-full object-cover" /> : null}<Field label={t(locale, "name")}><input name="displayName" defaultValue={user.displayName} className={control} /></Field><Field label={t(locale, "description")}><textarea name="biography" defaultValue={user.biography || ""} className={control} /></Field><Field label={t(locale, "language")}><select name="language" defaultValue={user.language} className={control}><option value="en">English</option><option value="tn">Setswana</option><option value="af">Afrikaans</option></select></Field><Field label="Who can see this profile"><select name="visibility" defaultValue={user.visibility} className={control}><option value="public">Public</option><option value="private">Private</option></select></Field><Field label={t(locale, "phone")}><input name="phone" defaultValue={user.phone || ""} className={control} /></Field><Field label="Profile photograph"><input name="avatar" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className={control} /></Field><Field label="Messages"><select name="messagePolicy" className={control} disabled={user.isMinor}><option value="connections">People I follow who follow me</option><option value="everyone">Signed-in adults</option><option value="none">No new messages</option></select></Field><button className={button}>{t(locale, "save")}</button></form> : null}
        {active === "messages" ? <Messages locale={locale} userId={user.id} conversation={query.conversation} /> : null}
        {active === "notifications" ? <Notifications locale={locale} userId={user.id} /> : null}
        {active === "security" ? <SecurityTab locale={locale} user={user} /> : null}
        {active === "privacy" ? (
          <div className="account-panel max-w-xl space-y-4">
            <section className="account-card space-y-2">
              <h2 className="font-serif text-2xl">{t(locale, "privacy")}</h2>
              <p className="text-sm text-muted">
                Rustenburg Today stores the account details you provide so you can sign in, publish where authorised, receive alerts you chose, and use city services. Profile visibility and message settings are under Profile. Notification choices are under Notifications.
              </p>
              <p className="text-sm text-muted">
                You can download a copy of your account data, change preferences, or close the account. Closing an account does not erase every legal record of orders or payments.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <form action={exportAction}><button className={button}>{t(locale, "export")}</button></form>
                <Link className={button} href={localePath(locale, "/account/deletion")}>{t(locale, "delete.account")}</Link>
                <Link className="text-sm font-semibold text-[#1d4e89]" href={localePath(locale, "/legal/privacy")}>{t(locale, "privacy")}</Link>
              </div>
            </section>
          </div>
        ) : null}
        {active === "deletion" ? <form action={deleteAction} className="max-w-md space-y-3"><HiddenLocale locale={locale} /><p className="text-sm">This closes the account, ends every session, removes the password and replaces the public name with “Deleted user”. Posts can remain under that name. Orders and payment records stay for the legal record. This cannot be undone.</p><Field label="Type DELETE"><input name="confirm" required className={control} autoComplete="off" /></Field>{user.hasPassword ? <Field label={t(locale, "password")}><input type="password" name="password" required className={control} /></Field> : <p className="text-sm">This account has no password. The signed-in session and the word DELETE are the confirmation.</p>}<button className={button}>{t(locale, "delete.account")}</button></form> : null}
        {active === "listings" ? <ListingsTab locale={locale} userId={user.id} /> : null}
        {active === "applications" ? <Applications locale={locale} userId={user.id} /> : null}
        {active === "orders" ? <Orders locale={locale} userId={user.id} /> : null}
        {active === "seller" ? <SellerStatement locale={locale} userId={user.id} /> : null}
        {active === "billing" ? <Billing locale={locale} userId={user.id} /> : null}
        {active === "alerts" ? <JobAlerts locale={locale} userId={user.id} /> : null}
        {active === "events" ? <List locale={locale} sql="SELECT event_id as id, registration_status as title, registration_status as status FROM event_registrations WHERE user_id = ?" userId={user.id} /> : null}
        {active === "courses" ? <Courses locale={locale} userId={user.id} /> : null}
        {active === "rewards" ? <Rewards locale={locale} userId={user.id} /> : null}
        {active === "advertisements" ? <Advertisements locale={locale} userId={user.id} /> : null}
      </div>
    </div>
  );
}

function Advertisements({ locale, userId }: { locale: string; userId: string }) {
  const campaigns = listAdvertiserCampaigns(userId);
  if (!campaigns.length) {
    return (
      <EmptyState
        locale={locale}
        title="No advertising campaigns"
        hint="Campaign rows appear after you submit an advertisement. Impressions and clicks stay at zero until the live campaign records viewable activity."
        createHref="/advertising"
        createLabel="Advertising desk"
      />
    );
  }
  return (
    <div className="space-y-3">
      <PaymentGateNotice />
      <SectionHeading
        title="Your campaigns"
        as="h2"
        summary="Approval and payment status come from advertising_campaigns. Payment becomes verified only after Paystack (or an admin waiver) — this page never invents paid."
      />
      {campaigns.map((item) => {
        const payment = String(item.payment_status);
        const paymentOk = payment === "verified" || payment === "waived";
        const stats = campaignStats(String(item.id));
        return (
          <article key={String(item.id)} className="glass-card space-y-2 p-4">
            <div className="flex flex-wrap gap-2">
              <StatusPill tone="champagne">{String(item.campaign_kind)}</StatusPill>
              <StatusPill tone={paymentOk ? "accent" : "warn"}>{payment}</StatusPill>
              <StatusPill tone={String(item.approval_status) === "approved" ? "brand" : "neutral"}>{String(item.approval_status)}</StatusPill>
              <StatusPill tone={String(item.status) === "live" ? "accent" : "neutral"}>{String(item.status)}</StatusPill>
            </div>
            <h2 className="font-serif text-2xl">{String(item.title)}</h2>
            <p className="text-sm text-muted">{String(item.placement)} · {String(item.start_date)} – {String(item.end_date)}</p>
            <p className="text-sm">
              {t(locale, "impressions")}: {stats.impressions} · {t(locale, "clicks")}: {stats.clicks}
              {stats.impressions ? ` · CTR ${stats.ctr}%` : ""}
            </p>
            <p className="text-xs text-muted">
              Counts are real advertising_events only (viewable impressions and clicks). Zeros mean no recorded activity yet — not an estimate.
            </p>
            {payment === "unpaid" ? (
              <div className="mt-3">
                <p className="mb-2 text-sm text-muted">This campaign stays unpaid until the payment provider confirms the charge.</p>
                <PaystackPayForm locale={locale} referenceType="campaign" referenceId={String(item.id)} returnPath="/account/advertisements" />
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

function Rewards({ locale, userId }: { locale: string; userId: string }) {
  const offers = listRewardOffers();
  return (
    <div className="space-y-3">
      <p>{t(locale, "points")}: {pointsBalance(userId)}</p>
      {offers.length ? offers.map((offer) => (
        <form key={String(offer.id)} action={deskAction} className="rounded-2xl bg-white p-4 dark:bg-white/5">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="redeem" />
          <input type="hidden" name="id" value={String(offer.id)} />
          <input type="hidden" name="return" value={localePath(locale, "/account/rewards")} />
          <p className="font-semibold">{String(offer.title)}</p>
          <p className="text-sm">{String(offer.description)} · {String(offer.points_cost)} points</p>
          <button className={`${button} mt-2`}>{t(locale, "save")}</button>
        </form>
      )) : <p>{t(locale, "empty")}</p>}
    </div>
  );
}

function Overview({ locale, userId, roles, verified }: { locale: string; userId: string; roles: string[]; verified: boolean }) {
  const contentOwner = roles.includes("department_editor") || roles.includes("administrator") || roles.includes("editor");
  const roleRequests = all<{ role_name: string; status: string }>(
    "SELECT role_name, status FROM role_requests WHERE user_id = ? ORDER BY created_at DESC",
    userId,
  );
  if (contentOwner) {
    return (
      <div className="space-y-4">
        <SectionHeading
          title="Content owner account"
          as="h2"
          summary="This login publishes headlines, department stories and page updates. Open your content desk to work."
        />
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={verified ? "accent" : "warn"}>{verified ? "Email verified" : "Email not verified"}</StatusPill>
          {roles.map((role) => (
            <StatusPill key={role} tone="champagne">
              {role}
            </StatusPill>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link className={button} href={localePath(locale, "/my")}>{t(locale, "hub.mine")}</Link>
          <Link className={button} href={localePath(locale, "/department")}>Open content desk</Link>
          {roles.some((role) => ["administrator", "editor", "moderator"].includes(role)) ? (
            <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/admin")}>Admin</Link>
          ) : null}
          <Link className="rounded-full border px-3 py-1" href={localePath(locale)}>Preview public site</Link>
          <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/account/security")}>Security</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <SectionHeading
        title="Rustenburg Today ID"
        as="h2"
        summary="Shortcuts into tools that already exist on your account. Role upgrades stay pending until an administrator approves them."
      />
      <div className="flex flex-wrap gap-2">
        <StatusPill tone={verified ? "accent" : "warn"}>{verified ? "Email verified" : "Email not verified"}</StatusPill>
        <StatusPill tone="brand">{t(locale, "points")}: {pointsBalance(userId)}</StatusPill>
        {roles.map((role) => (
          <StatusPill key={role} tone="neutral">
            {role}
          </StatusPill>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link className={button} href={localePath(locale, "/my")}>{t(locale, "hub.mine")}</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/submit")}>Submission centre</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/my/submissions")}>My submissions</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/community/new")}>Write a post</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/tickets")}>Tickets</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/education")}>Education</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/property")}>Property</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/safetrack")}>SafeTrack</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/plans")}>Plans</Link>
      </div>
      <form action={roleAction} className="glass-card flex flex-wrap items-end gap-2 p-4">
        <HiddenLocale locale={locale} />
        <input type="hidden" name="mode" value="request" />
        <Field label="Apply for a platform role">
          <select id="role-request" name="role" className={control}>{REQUEST_ONLY_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}</select>
        </Field>
        <button className={button}>Apply</button>
      </form>
      {roleRequests.length ? (
        <ul className="space-y-1 text-sm">
          {roleRequests.map((request) => (
            <li key={`${request.role_name}-${request.status}`} className="flex flex-wrap items-center gap-2">
              <span>{request.role_name}</span>
              <StatusPill tone={request.status === "pending" ? "warn" : request.status === "approved" ? "accent" : "neutral"}>{request.status}</StatusPill>
            </li>
          ))}
        </ul>
      ) : null}
      <form action={organisationAction} className="flex flex-wrap gap-2">
        <HiddenLocale locale={locale} />
        <input name="name" placeholder="Organisation name" className={control} />
        <button className={button}>Register organisation</button>
      </form>
      <p className="text-sm text-muted">A standard account can read, buy, learn and take part in the community. Selling, hiring, publishing news, teaching, organising events and listing property stay inactive until an administrator approves the application.</p>
    </div>
  );
}

function Notifications({ locale, userId }: { locale: string; userId: string }) {
  const topics = followedTopics(userId);
  const stories = followedStories(userId);
  const notes = listNotifications(userId);
  const official = officialNewsSubscribed(userId);
  const back = localePath(locale, "/account/notifications");
  return (
    <div className="account-panel space-y-6">
      <section className="account-card">
        <h2 className="font-serif text-2xl">{t(locale, "account.officialNews")}</h2>
        <p className="mt-2 text-sm text-muted">{t(locale, "account.officialNewsHelp")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {official.inApp ? (
            <>
              <p className="text-sm font-semibold text-emerald">{t(locale, "home.subscribeActive")}</p>
              <form action={newsSubscribeAction}>
                <HiddenLocale locale={locale} />
                <input type="hidden" name="intent" value="unsubscribe" />
                <input type="hidden" name="return" value={back} />
                <button className={button}>{t(locale, "home.unsubscribe")}</button>
              </form>
            </>
          ) : (
            <form action={newsSubscribeAction} className="flex flex-wrap items-end gap-3">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="intent" value="subscribe" />
              <input type="hidden" name="return" value={back} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="email" value="yes" />
                {t(locale, "home.subscribeEmail")}
              </label>
              <button className={button}>{t(locale, "home.subscribeNow")}</button>
            </form>
          )}
          {official.email ? <p className="text-xs text-muted">{t(locale, "home.subscribeEmailOn")}</p> : null}
        </div>
      </section>
      <section className="account-card">
        <h2 className="flex items-center gap-2 font-serif text-2xl"><span className="pulse-lamp is-live" aria-hidden="true" />Story tracker</h2>
        {stories.length ? (
          <ul className="mt-2 space-y-2 text-sm">
            {stories.map((story) => (
              <li key={`${story.kind}:${story.id}`} className="flex items-center gap-2">
                <span className="pulse-lamp is-live" aria-hidden="true" />
                <Link href={localePath(locale, story.href)}>{story.title}</Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm">No story is being tracked. Open a published story and choose Track this story.</p>}
      </section>
      <section className="account-card">
        <h2 className="font-serif text-2xl">Followed topics</h2>
        {topics.length ? topics.map((topic) => (
          <form key={topic} action={topicAction} className="mt-2 flex items-center gap-3 text-sm">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="category" value={topic} />
            <input type="hidden" name="return" value={back} />
            <span>{topic}</span>
            <button className="font-semibold text-[#1d4e89]">Unfollow</button>
          </form>
        )) : <p className="text-sm">Follow a news category from the news page. Alerts stay inside this account.</p>}
      </section>
      <section className="account-card">
        <h2 className="font-serif text-2xl">Department desk alerts</h2>
        <p className="mt-2 text-sm text-muted">Optionally follow one department desk for in-app notices when that desk publishes. Official news subscription above covers all original journalism.</p>
        <form action={simpleAction} className="mt-3 flex flex-wrap items-end gap-3">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="alert" />
          <input type="hidden" name="channel" value="in_app" />
          <input type="hidden" name="return" value={back} />
          <Field label="Department">
            <select
              name="category"
              className={control}
              required
              defaultValue=""
            >
              <option value="" disabled>
                Choose a desk
              </option>
              {manageableSections().map((slug) => {
                const section = sectionBySlug(slug);
                return (
                  <option key={slug} value={`desk:${slug}`}>
                    {section ? t(locale, section.titleKey) : slug}
                  </option>
                );
              })}
            </select>
          </Field>
          <button className={button}>Follow desk</button>
        </form>
      </section>
      <section className="account-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl">{t(locale, "notifications")}</h2>
          <form action={simpleAction}>
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="read-notes" />
            <input type="hidden" name="return" value={back} />
            <button className="text-sm font-semibold text-[#1d4e89]">{t(locale, "account.markRead")}</button>
          </form>
        </div>
        {notes.length ? (
          <ul className="space-y-2">
            {notes.map((item) => (
              <li key={item.id} className={`rounded-2xl p-3 ${item.read_at ? "bg-white/60 dark:bg-white/5" : "bg-white dark:bg-white/10"}`}>
                <strong>{item.title}</strong>
                <p>{item.body}</p>
                {item.target_url ? <Link className="text-sm font-semibold text-[#1d4e89]" href={localePath(locale, item.target_url)}>Open</Link> : null}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm">No notifications yet.</p>}
      </section>
    </div>
  );
}

function Applications({ locale, userId }: { locale: string; userId: string }) {
  const rows = listApplications(userId);
  return (
    <div className="space-y-4">
      <SectionHeading title="Applications" as="h2" summary="Saved CV details and jobs you applied for from this account." />
      <form action={cvAction} className="glass-card max-w-lg space-y-2 p-4"><HiddenLocale locale={locale} /><input name="headline" placeholder="Headline" className={control} /><input name="skills" placeholder="Skills" className={control} /><textarea name="experience" placeholder="Experience" className={control} /><textarea name="education" placeholder="Education" className={control} /><button className={button}>Save CV</button></form>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={String(row.id)} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3">
              {row.job_status === "published" ? (
                <Link className="font-semibold" href={localePath(locale, `/jobs/${row.job_id}`)}>{String(row.title)}</Link>
              ) : (
                <strong>{String(row.title)}</strong>
              )}
              <StatusPill tone="champagne">{String(row.status)}</StatusPill>
              {row.closing_date ? <span className="text-sm text-muted">Closes {String(row.closing_date).slice(0, 10)}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState locale={locale} title="No applications yet" hint="When you apply for a published vacancy, it appears here with the real application status." createHref="/jobs" createLabel="Browse jobs" />
      )}
    </div>
  );
}

function Messages({ locale, userId, conversation }: { locale: string; userId: string; conversation?: string }) {
  const conversations = listConversations(userId);
  const messages = conversation ? listMessages(userId, conversation) : [];
  const enquiries = listOwnedEnquiries(userId);
  return (
    <div className="space-y-6">
      <p className="text-sm">Personal private chat is closed. A reply here continues an enquiry that was already opened from a listing or a business.</p>
      {enquiries.length ? (
        <section>
          <h2 className="font-serif text-2xl">Enquiry inbox</h2>
          <ul className="mt-2 space-y-2">{enquiries.map((item) => <li key={item.id} className="rounded-2xl bg-white p-3 text-sm dark:bg-white/5"><span className="uppercase text-[#1d4e89]">{item.kind}</span> · {item.title}<p>{item.message}</p>{item.conversation_id ? <Link className="font-semibold" href={localePath(locale, `/account/messages?conversation=${item.conversation_id}`)}>Open</Link> : null}</li>)}</ul>
        </section>
      ) : null}
    <div className="grid gap-4 md:grid-cols-2">
      <ul>{conversations.map((item) => <li key={String(item.id)}><Link href={localePath(locale, `/account/messages?conversation=${item.id}`)}>{String(item.conversation_type || "message")} · {String(item.subject || item.last_message || "Conversation")}</Link></li>)}</ul>
      <div>
        {messages.map((item) => <p key={String(item.id)} className="mb-2"><strong>{String(item.display_name)}:</strong> {String(item.message_body)}</p>)}
        {conversation ? <form action={messageAction} className="space-y-2"><HiddenLocale locale={locale} /><input type="hidden" name="conversationId" value={conversation} /><textarea name="body" className={control} required /><button className={button}>{t(locale, "send")}</button></form> : null}
      </div>
    </div>
    </div>
  );
}

function Orders({ locale, userId }: { locale: string; userId: string }) {
  const rows = all<{ id: string; payment_status: string; order_status: string; side: string }>(
    "SELECT id, payment_status, order_status, CASE WHEN buyer_id = ? THEN 'buyer' ELSE 'seller' END as side FROM marketplace_orders WHERE buyer_id = ? OR seller_id = ? ORDER BY created_at DESC",
    userId,
    userId,
    userId,
  );
  if (!rows.length) {
    return (
      <div className="space-y-3">
        <SectionHeading title="Orders" as="h2" summary="Buyer and seller marketplace orders for this account." />
        <EmptyState
          locale={locale}
          title="No marketplace orders yet"
          hint="Orders appear after checkout. Payment stays unpaid until the provider confirms it — this page never invents paid status."
          createHref="/marketplace"
          createLabel="Browse marketplace"
        />
        <p className="text-sm">
          <Link className="font-semibold text-emerald" href={localePath(locale, "/account/seller")}>
            Open seller payout statement
          </Link>
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <PaymentGateNotice />
      <SectionHeading title="Orders" as="h2" summary="Payment stays unpaid until the payment provider confirms it. This page cannot mark an order paid." />
      <p className="text-sm">
        <Link className="font-semibold text-emerald" href={localePath(locale, "/account/seller")}>
          Open seller payout statement
        </Link>
        {" · "}
        <Link className="font-semibold text-emerald" href={localePath(locale, "/cart")}>
          Cart
        </Link>
      </p>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="glass-card space-y-2 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="neutral">{row.side === "buyer" ? "You ordered" : "Customer order"}</StatusPill>
              <StatusPill tone={row.payment_status === "paid" ? "accent" : "warn"}>{row.payment_status}</StatusPill>
              <StatusPill tone="champagne">{row.order_status}</StatusPill>
            </div>
            {row.side === "buyer" && row.payment_status === "unpaid" && row.order_status === "placed" ? (
              <div className="flex flex-wrap gap-2">
                <PaystackPayForm locale={locale} referenceType="order" referenceId={row.id} returnPath="/account/orders" />
                <form action={orderAction}>
                  <HiddenLocale locale={locale} />
                  <input type="hidden" name="intent" value="cancel" />
                  <input type="hidden" name="id" value={row.id} />
                  <button className={button}>Cancel unpaid order</button>
                </form>
              </div>
            ) : null}
            {row.side === "seller" && row.payment_status === "paid" ? (
              <form action={orderAction} className="flex flex-wrap items-center gap-2">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="intent" value="fulfil" />
                <input type="hidden" name="id" value={row.id} />
                <select name="status" className={control} defaultValue={["collection_ready", "shipped", "completed"].includes(row.order_status) ? row.order_status : "collection_ready"}>
                  <option value="collection_ready">Collection ready</option>
                  <option value="shipped">Shipped</option>
                  <option value="completed">Completed</option>
                </select>
                <button className={button}>Update fulfilment</button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function payoutStatusLabel(status: string): string {
  if (status === "owed") return "owed · scheduled for offline bank transfer";
  if (status === "paid_offline") return "paid offline";
  if (status === "transfer_pending") return "provider transfer pending (not offline)";
  if (status === "transfer_success") return "provider transfer success";
  if (status === "transfer_failed") return "provider transfer failed";
  return status;
}

function SellerStatement({ locale, userId }: { locale: string; userId: string }) {
  const rows = listBeneficiaryPayoutObligations(userId);
  const bank = getMyPayoutBankProfile(userId);
  const balance = payoutBalanceSummary(userId);
  return (
    <div className="space-y-4">
      <h2 className="font-serif text-2xl">Seller / organiser statements</h2>
      <p className="text-sm text-muted">
        Read-only ledger after verified marketplace or ticket payments. Lines stay owed (scheduled for offline settlement) until an administrator marks paid_offline after a manual bank transfer.
        Bank transfer is offline until a provider payout product (for example Paystack Transfer) exists — this page cannot auto-pay your bank account.
      </p>
      <p className="text-sm">
        Currently owed (net): <Money cents={balance.owedNetCents} /> · {balance.owedCount} open obligation
        {balance.owedCount === 1 ? "" : "s"} · paid offline historically: <Money cents={balance.paidOfflineNetCents} />
      </p>
      <p className="text-sm text-muted">{balance.offlineEligibilityReason}</p>
      <p className="text-sm text-muted">{balance.transferProviderReason}</p>
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/account/billing")}>
          Billing
        </Link>
        {" · "}
        <Link className="font-semibold" href={localePath(locale, "/account/orders")}>
          Orders
        </Link>
      </p>
      <section className="space-y-3 rounded-2xl bg-white p-4 dark:bg-white/5">
        <h3 className="font-serif text-xl">Payout bank details</h3>
        <p className="text-sm text-muted">
          Stored for offline EFT and future Transfer readiness. Saving a profile does not create a Paystack recipient and does not move money.
        </p>
        {bank ? (
          <p className="text-sm">
            On file: {bank.account_name} · {bank.bank_name}
            {bank.bank_code ? ` · code ${bank.bank_code}` : ""} · ****{bank.account_last4}
            {" · "}
            {bank.kyc_status === "reviewed_offline" ? "reviewed offline for EFT" : "unverified (seller-entered only)"}
          </p>
        ) : (
          <p className="text-sm">No bank profile on file yet.</p>
        )}
        <form action={orderAction} className="grid max-w-lg gap-3">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="payout_bank" />
          <Field label="Account holder name">
            <input name="accountName" required defaultValue={bank?.account_name || ""} className={control} autoComplete="name" />
          </Field>
          <Field label="Bank name">
            <input name="bankName" required defaultValue={bank?.bank_name || ""} className={control} placeholder="e.g. Absa, FNB, Capitec" />
          </Field>
          <Field label="Bank code (optional, for future Transfer)">
            <input name="bankCode" defaultValue={bank?.bank_code || ""} className={control} inputMode="numeric" placeholder="Branch / Paystack bank code" />
          </Field>
          <Field label="Account number">
            <input name="accountNumber" required defaultValue={bank?.account_number || ""} className={control} inputMode="numeric" autoComplete="off" />
          </Field>
          <button className={button}>{bank ? "Update bank details" : "Save bank details"}</button>
        </form>
      </section>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="space-y-1 rounded-2xl bg-white p-3 text-sm dark:bg-white/5">
              <p>
                {row.reference_type} · {payoutStatusLabel(row.status)}
              </p>
              <p>
                Gross <Money cents={row.gross_cents} /> · fee <Money cents={row.fee_cents} /> · net <Money cents={row.net_cents} />
              </p>
              <p className="text-muted">
                {row.created_at.slice(0, 19).replace("T", " ")}
                {row.notes ? ` · ${row.notes}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p>No payout obligations on this account yet.</p>
      )}
    </div>
  );
}

function Billing({ locale, userId }: { locale: string; userId: string }) {
  const rows = listUserPayments(userId);
  const subscriptions = all<{ id: string; name: string; status: string; amount_cents: number; period_end: string | null; billing_interval: string | null }>(
    `SELECT s.id, p.name, s.status, s.amount_cents, s.period_end, s.billing_interval
     FROM business_subscriptions s
     JOIN commercial_plans p ON p.code = s.plan_code
     WHERE s.user_id = ?
     ORDER BY s.created_at DESC`,
    userId,
  );
  const payouts = listBeneficiaryPayoutObligations(userId);
  const payoutCsv = listMyPayoutObligationsCsv(userId);
  const payoutCsvHref = `data:text/csv;charset=utf-8,${encodeURIComponent(payoutCsv)}`;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Payment history from verified and pending records on your account. This page cannot invent or mark payments.</p>
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/plans")}>Open plans</Link>
        {" · "}
        <Link className="font-semibold" href={localePath(locale, "/my")}>My Rustenburg</Link>
        {" · "}
        <Link className="font-semibold" href={localePath(locale, "/account/seller")}>Full seller / organiser statement</Link>
        {" · "}
        <a className="font-semibold" href={payoutCsvHref} download="seller-payout-statement.csv">
          Download statement CSV
        </a>
      </p>
      <section className="space-y-2">
        <h2 className="font-serif text-2xl">Subscriptions</h2>
        <p className="text-sm text-muted">Plan period end dates come from verified payment fulfilment. Unpaid plans have no period yet.</p>
        {subscriptions.length ? (
          <ul className="space-y-2">
            {subscriptions.map((row) => (
              <li key={row.id} className="rounded-2xl bg-white p-3 text-sm dark:bg-white/5">
                {row.name} · {row.status} · <Money cents={row.amount_cents} />
                {row.billing_interval ? ` · ${row.billing_interval}` : ""}
                {row.period_end ? (
                  <span className="block text-muted">Period ends {row.period_end.slice(0, 10)}</span>
                ) : (
                  <span className="block text-muted">No period end on file</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No subscription on this account yet.</p>
        )}
      </section>
      <section className="space-y-2 border-t border-black/10 pt-4 dark:border-white/10">
        <h2 className="font-serif text-2xl">Pay history</h2>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="rounded-2xl bg-white p-3 text-sm dark:bg-white/5">
              {row.reference_type} · {row.status} · <Money cents={row.amount_cents} /> · {row.provider}
              <span className="block text-muted">{row.created_at.slice(0, 19).replace("T", " ")}{row.verified_at ? ` · verified ${row.verified_at.slice(0, 19).replace("T", " ")}` : ""}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>No payment records on this account yet.</p>
      )}
      </section>
      <section className="space-y-2 border-t border-black/10 pt-4 dark:border-white/10">
        <h2 className="font-serif text-2xl">Seller / organiser statements</h2>
        <p className="text-sm text-muted">
          Owed lines are scheduled for offline bank transfer only. Nothing here triggers an automatic Paystack Transfer.
        </p>
        {payouts.length ? (
          <ul className="space-y-2">
            {payouts.map((row) => (
              <li key={row.id} className="rounded-2xl bg-white p-3 text-sm dark:bg-white/5">
                {row.reference_type} · {payoutStatusLabel(row.status)} · gross <Money cents={row.gross_cents} /> · fee <Money cents={row.fee_cents} /> · net <Money cents={row.net_cents} />
                <span className="block text-muted">{row.created_at.slice(0, 19).replace("T", " ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No seller or organiser payout lines yet.</p>
        )}
      </section>
    </div>
  );
}

function ListingsTab({ locale, userId }: { locale: string; userId: string }) {
  const products = all<{ id: string; title: string; status: string; slug: string }>(
    "SELECT id, title, listing_status as status, slug FROM products WHERE seller_id = ?",
    userId,
  );
  const properties = all<{ id: string; title: string; status: string }>(
    "SELECT id, title, status FROM properties WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC",
    userId,
  );
  const businesses = all<{ id: string; name: string; status: string; slug: string; verification_status: string }>(
    "SELECT id, name, status, slug, verification_status FROM businesses WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC",
    userId,
  );
  const viewings = listOwnerViewingRequests(userId, 20);
  const pendingViewings = viewings.filter((row) => row.status === "requested").length;
  return (
    <div className="space-y-6">
      <SectionHeading
        title="Your listings"
        as="h2"
        summary="Business, marketplace and property rows you own. Status pills reflect stored review state — nothing here marks a payment paid."
      />
      <section className="space-y-2">
        <SectionHeading title="Business directory" as="h3" summary="Directory registrations you own. News wires are never registered as businesses." />
        {businesses.length ? (
          <ul className="space-y-2">
            {businesses.map((row) => (
              <li key={row.id} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3">
                <Link className="font-semibold" href={localePath(locale, `/business/${row.slug}`)}>
                  {row.name}
                </Link>
                <span className="flex flex-wrap gap-2">
                  <StatusPill tone={row.status === "published" ? "brand" : "neutral"}>{row.status}</StatusPill>
                  <StatusPill tone={row.verification_status === "verified" ? "accent" : "warn"}>{row.verification_status}</StatusPill>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState locale={locale} title="No businesses registered" hint="Register a local business. It stays pending until verification." createHref="/business/new" createLabel="Register a business" />
        )}
      </section>
      <section className="space-y-2">
        <SectionHeading title="Marketplace listings" as="h3" summary="Products you listed for sale. Checkout stays unpaid until Paystack verifies." />
        {products.length ? (
          <ul className="space-y-2">
            {products.map((row) => (
              <li key={row.id} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3">
                <Link className="font-semibold" href={localePath(locale, `/marketplace/${row.slug}`)}>
                  {row.title}
                </Link>
                <StatusPill tone={row.status === "published" ? "accent" : "warn"}>{row.status}</StatusPill>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState locale={locale} title="No marketplace products yet" hint="List a product for review. Checkout stays unpaid until Paystack verifies." createHref="/marketplace/new" createLabel="List a product" />
        )}
      </section>
      <section className="space-y-2">
        <SectionHeading title="Property listings" as="h3" summary="Your property rows. Public board shows published listings only." />
        {properties.length ? (
          <ul className="space-y-2">
            {properties.map((row) => (
              <li key={row.id} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3">
                <Link className="font-semibold" href={localePath(locale, `/property/${row.id}`)}>
                  {row.title}
                </Link>
                <StatusPill tone={row.status === "published" ? "accent" : "warn"}>{row.status}</StatusPill>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState locale={locale} title="No property listings yet" hint="List a property. It stays off the public page until reviewed." createHref="/property/new" createLabel="List a property" />
        )}
      </section>
      <section className="space-y-2">
        <SectionHeading title="Viewing requests" as="h3" summary="Schedule or decline buyer viewing requests on properties you own." />
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={viewings.length ? "brand" : "neutral"}>{viewings.length} total</StatusPill>
          {pendingViewings ? <StatusPill tone="warn">{pendingViewings} awaiting response</StatusPill> : null}
        </div>
        {viewings.length ? (
          <ul className="space-y-3">
            {viewings.map((row) => (
              <li key={row.id} className="glass-card space-y-2 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{row.property_title}</p>
                  <StatusPill tone={row.status === "scheduled" ? "accent" : row.status === "declined" ? "neutral" : "warn"}>{row.status}</StatusPill>
                  <span className="text-muted">{row.requested_for}</span>
                </div>
                {row.note ? <p className="text-muted">{row.note}</p> : null}
                {row.status === "requested" ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <form action={viewingRespondAction}>
                      <HiddenLocale locale={locale} />
                      <input type="hidden" name="return" value="/account/listings" />
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="status" value="scheduled" />
                      <button className={button}>Mark scheduled</button>
                    </form>
                    <form action={viewingRespondAction}>
                      <HiddenLocale locale={locale} />
                      <input type="hidden" name="return" value="/account/listings" />
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="status" value="declined" />
                      <button className={button}>Decline</button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState locale={locale} title="No viewing requests yet" hint="When buyers request a viewing on your published properties, schedule or decline them here." />
        )}
      </section>
    </div>
  );
}

function JobAlerts({ locale, userId }: { locale: string; userId: string }) {
  const alerts = listJobAlerts(userId);
  return (
    <div className="space-y-4">
      <SectionHeading title="Job alerts" as="h2" summary="Keyword watches notify you in-app when matching published jobs appear." />
      <form action={jobAlertAction} className="glass-card flex flex-wrap gap-2 p-4">
        <HiddenLocale locale={locale} />
        <input type="hidden" name="return" value="/account/alerts" />
        <input type="hidden" name="intent" value="create" />
        <input name="query" required placeholder="Keywords, such as mining" className={control} />
        <button className={button}>Save job alert</button>
      </form>
      {alerts.length ? (
        <ul className="space-y-2">
          {alerts.map((alert) => (
            <li key={alert.id} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span className="flex flex-wrap items-center gap-2">
                {alert.query}
                <StatusPill tone={alert.enabled ? "accent" : "neutral"}>{alert.enabled ? "on" : "off"}</StatusPill>
                <span className="text-muted">{alert.createdAt.slice(0, 10)}</span>
              </span>
              {alert.enabled ? (
                <form action={jobAlertAction}>
                  <HiddenLocale locale={locale} />
                  <input type="hidden" name="return" value="/account/alerts" />
                  <input type="hidden" name="intent" value="disable" />
                  <input type="hidden" name="id" value={alert.id} />
                  <button className={button}>Turn off</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState locale={locale} title="No job alerts yet" hint="Save a keyword watch above. This list stays empty until you create one." createHref="/jobs" createLabel="Browse jobs" />
      )}
    </div>
  );
}

function List({ sql, userId, locale }: { sql: string; userId: string; locale: string }) {
  const rows = all<Record<string, unknown>>(sql, userId);
  if (!rows.length) {
    return <EmptyState locale={locale} title="Nothing here yet" hint="Registrations and purchases for this tab stay empty until you take that action on the live site." />;
  }
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={String(row.id)} className="glass-card flex flex-wrap items-center gap-2 p-3">
          <span>{String(row.title)}</span>
          <StatusPill tone="champagne">{String(row.status)}</StatusPill>
        </li>
      ))}
    </ul>
  );
}

function Courses({ locale, userId }: { locale: string; userId: string }) {
  const rows = all<{ id: string; course_id: string; enrolment_status: string; title: string | null; price_cents: number | null }>(
    `SELECT e.id, e.course_id, e.enrolment_status, c.title, c.price_cents
     FROM course_enrolments e
     LEFT JOIN courses c ON c.id = e.course_id
     WHERE e.user_id = ?
     ORDER BY e.created_at DESC`,
    userId,
  );
  if (!rows.length) {
    return (
      <EmptyState
        locale={locale}
        title="No course enrolments"
        hint="Enrolments appear after you join a published course. Pending payment stays unpaid until Paystack confirms."
        createHref="/learn"
        createLabel="Browse courses"
      />
    );
  }
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.id} className="glass-card space-y-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{row.title || row.course_id}</span>
            <StatusPill tone={row.enrolment_status === "pending_payment" ? "warn" : "accent"}>{row.enrolment_status}</StatusPill>
            {row.price_cents != null && row.price_cents > 0 ? <Money cents={row.price_cents} /> : null}
          </div>
          {row.enrolment_status === "pending_payment" ? (
            <div className="space-y-2">
              <p className="text-sm text-muted">
                Enrolment stays pending until the payment provider confirms the charge. This page cannot mark it paid.
              </p>
              <PaystackPayForm locale={locale} referenceType="course" referenceId={row.id} returnPath="/account/courses" />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function SecurityTab({
  locale,
  user,
}: {
  locale: string;
  user: {
    id: string;
    hasPassword: boolean;
  };
}) {
  const linked = listOAuthProviders(user.id);
  return (
    <div className="max-w-md space-y-8">
      {user.hasPassword ? (
        <form action={passwordAction} className="space-y-3">
          <HiddenLocale locale={locale} />
          <h2 className="font-serif text-2xl">{t(locale, "password")}</h2>
          <Field label="Current">
            <input type="password" name="current" className={control} required />
          </Field>
          <Field label={t(locale, "password")}>
            <input type="password" name="password" className={control} required />
          </Field>
          <button className={button}>{t(locale, "save")}</button>
        </form>
      ) : (
        <p className="text-sm">
          This account has no password yet. Use <Link href={localePath(locale, "/auth/forgot")}>password reset</Link> to set one.
          Email is delivered only when SMTP is configured.
        </p>
      )}

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">{t(locale, "oauth.linked")}</h2>
        {linked.length ? (
          <ul className="space-y-2">
            {linked.map((provider) => (
              <li key={provider} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/70 p-3 text-sm dark:bg-white/5">
                <span className="capitalize">{provider}</span>
                <form action={unlinkOAuthAction}>
                  <HiddenLocale locale={locale} />
                  <input type="hidden" name="provider" value={provider} />
                  <button className={button}>{t(locale, "oauth.unlink")}</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No Google, Apple, or Facebook sign-in is linked yet.</p>
        )}
        {user.hasPassword ? (
          <div className="space-y-3">
            <p className="text-sm">{t(locale, "oauth.link")}. Confirm your password first. Accounts are never merged only because emails match.</p>
            {googleConfigured() && !linked.includes("google") ? (
              <form action={linkOAuthAction} className="space-y-2 rounded-2xl bg-white/70 p-3 dark:bg-white/5">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="provider" value="google" />
                <Field label={t(locale, "password")}>
                  <input type="password" name="password" required className={control} />
                </Field>
                <button className={button}>Link Google</button>
              </form>
            ) : null}
            {appleConfigured() && !linked.includes("apple") ? (
              <form action={linkOAuthAction} className="space-y-2 rounded-2xl bg-white/70 p-3 dark:bg-white/5">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="provider" value="apple" />
                <Field label={t(locale, "password")}>
                  <input type="password" name="password" required className={control} />
                </Field>
                <button className={button}>Link Apple</button>
              </form>
            ) : null}
            {facebookConfigured() && !linked.includes("facebook") ? (
              <form action={linkOAuthAction} className="space-y-2 rounded-2xl bg-white/70 p-3 dark:bg-white/5">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="provider" value="facebook" />
                <Field label={t(locale, "password")}>
                  <input type="password" name="password" required className={control} />
                </Field>
                <button className={button}>Link Facebook</button>
              </form>
            ) : null}
            {!googleConfigured() && !appleConfigured() && !facebookConfigured() ? (
              <p className="text-sm text-muted">Google, Apple, and Facebook linking stay unavailable until provider credentials are configured on the server.</p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm">Set a password before linking or unlinking social sign-in when it is your only method.</p>
        )}
      </section>
    </div>
  );
}
