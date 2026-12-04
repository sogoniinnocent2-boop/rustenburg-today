import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { Field, HiddenLocale, Money, Notice, PageIntro, button, control } from "@/components/chrome";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/server/session";
import { PaystackPayForm } from "@/components/paystack-pay";
import { deleteAction, deskAction, exportAction, jobAlertAction, linkOAuthAction, messageAction, newsSubscribeAction, orderAction, passwordAction, profileAction, roleAction, signOutAction, cvAction, organisationAction, simpleAction, topicAction, unlinkOAuthAction, viewingRespondAction } from "@/server/actions";
import { facebookConfigured } from "@/server/facebook";
import { googleConfigured } from "@/server/google";
import { listOAuthProviders } from "@/server/oauth";
import { listConversations, listMessages, listOwnedEnquiries, pointsBalance } from "@/server/engage";
import { followedStories, followedTopics, listNotifications, officialNewsSubscribed } from "@/server/alerts";
import { listApplications } from "@/server/city";
import { listRewardOffers } from "@/server/city";
import { listAdvertiserCampaigns } from "@/server/commerce";
import { manageableSections } from "@/server/departments";
import { all } from "@/server/db";
import { REQUEST_ONLY_ROLES } from "@/server/access";
import { sectionBySlug } from "@/lib/sections";
import { getMyPayoutBankProfile, listBeneficiaryPayoutObligations, listMyPayoutObligationsCsv, listUserPayments, payoutBalanceSummary } from "@/server/payments";
import { listJobAlerts, listOwnerViewingRequests } from "@/server/platform";

const tabs = ["overview", "profile", "messages", "notifications", "security", "privacy", "deletion", "listings", "applications", "orders", "seller", "billing", "events", "courses", "rewards", "advertisements", "alerts"];

export default async function AccountPage({ params, searchParams }: { params: Promise<{ locale: string; tab?: string[] }>; searchParams: Promise<{ error?: string; notice?: string; conversation?: string }> }) {
  const { locale, tab } = await params;
  const query = await searchParams;
  const active = tab?.[0] || "overview";
  if (!tabs.includes(active)) notFound();
  const user = await currentUser();
  if (!user) redirect(localePath(locale, "/auth/sign-in"));
  return (
    <div className="account-shell">
      <nav className="glass-card space-y-3 p-3 text-sm" aria-label="Account">
        {([["Identity", ["overview", "profile", "security", "privacy", "deletion"]], ["Your work", ["messages", "notifications", "listings", "applications", "orders", "seller", "billing", "events", "courses", "rewards", "advertisements", "alerts"]]] as const).map(([label, items]) => (
          <div key={label}>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
            {items.map((item) => <Link key={item} className={item === active ? "nav-link font-bold text-emerald" : "nav-link"} href={localePath(locale, `/account/${item === "overview" ? "" : item}`)} aria-current={item === active ? "page" : undefined}>{item}</Link>)}
          </div>
        ))}
        <form action={signOutAction}><HiddenLocale locale={locale} /><button className="nav-link w-full text-left text-muted">{t(locale, "signOut")}</button></form>
      </nav>
      <div>
        <PageIntro locale={locale} title={user.displayName} summary={`@${user.username}`} />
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
        {active === "events" ? <List sql="SELECT event_id as id, registration_status as title, registration_status as status FROM event_registrations WHERE user_id = ?" userId={user.id} /> : null}
        {active === "courses" ? <Courses locale={locale} userId={user.id} /> : null}
        {active === "rewards" ? <Rewards locale={locale} userId={user.id} /> : null}
        {active === "advertisements" ? <Advertisements locale={locale} userId={user.id} /> : null}
      </div>
    </div>
  );
}

function Advertisements({ locale, userId }: { locale: string; userId: string }) {
  const campaigns = listAdvertiserCampaigns(userId);
  if (!campaigns.length) return <p>{t(locale, "empty")}</p>;
  return (
    <div className="space-y-3">
      {campaigns.map((item) => (
        <article key={String(item.id)} className="rounded-2xl bg-white p-4 dark:bg-white/5">
          <p className="text-xs uppercase text-emerald">{String(item.campaign_kind)} · {String(item.placement)}</p>
          <h2 className="font-serif text-2xl">{String(item.title)}</h2>
          <p className="text-sm">{String(item.approval_status)} · {String(item.payment_status)} · {String(item.start_date)} – {String(item.end_date)}</p>
          <p className="text-sm">{t(locale, "impressions")}: {String(item.impressions)} · {t(locale, "clicks")}: {String(item.clicks)}</p>
          {String(item.payment_status) === "unpaid" ? (
            <div className="mt-3">
              <p className="mb-2 text-sm text-muted">This campaign stays unpaid until the payment provider confirms the charge.</p>
              <PaystackPayForm locale={locale} referenceType="campaign" referenceId={String(item.id)} returnPath="/account/advertisements" />
            </div>
          ) : null}
        </article>
      ))}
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
  if (contentOwner) {
    return (
      <div className="space-y-4">
        <p>Content owner account · {verified ? "Email verified." : "Email not verified yet."}</p>
        <p className="max-w-2xl text-sm">This login is for people who keep the public website informative — headlines, department stories and page updates. Open your content desk to publish.</p>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link className={`${button}`} href={localePath(locale, "/my")}>{t(locale, "hub.mine")}</Link>
          <Link className={`${button}`} href={localePath(locale, "/department")}>Open content desk</Link>
          {roles.some((role) => ["administrator", "editor", "moderator"].includes(role)) ? <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/admin")}>Admin</Link> : null}
          <Link className="rounded-full border px-3 py-1" href={localePath(locale)}>Preview public site</Link>
          <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/account/security")}>Security</Link>
        </div>
        <p className="text-sm text-muted">Roles: {roles.join(", ")}</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p>Rustenburg Today ID · {verified ? "Email verified." : "Email not verified yet."}</p>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link className={`${button}`} href={localePath(locale, "/my")}>{t(locale, "hub.mine")}</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/community/new")}>Write a post</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/tickets")}>Tickets</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/education")}>Education</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/property")}>Property</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/safetrack")}>SafeTrack</Link>
        <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/plans")}>Plans</Link>
      </div>
      <p>{t(locale, "points")}: {pointsBalance(userId)}</p>
      <p className="text-sm">{roles.join(", ")}</p>
      <form action={roleAction} className="flex flex-wrap gap-2">
        <HiddenLocale locale={locale} />
        <input type="hidden" name="mode" value="request" />
        <label className="text-sm font-semibold" htmlFor="role-request">Apply for a platform role</label>
        <select id="role-request" name="role" className={control}>{REQUEST_ONLY_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}</select>
        <button className={button}>Apply</button>
      </form>
      {all<{ role_name: string; status: string }>("SELECT role_name, status FROM role_requests WHERE user_id = ? ORDER BY created_at DESC", userId).map((request) => <p key={`${request.role_name}-${request.status}`} className="text-sm">{request.role_name}: {request.status}</p>)}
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
      <form action={cvAction} className="max-w-lg space-y-2"><HiddenLocale locale={locale} /><input name="headline" placeholder="Headline" className={control} /><input name="skills" placeholder="Skills" className={control} /><textarea name="experience" placeholder="Experience" className={control} /><textarea name="education" placeholder="Education" className={control} /><button className={button}>Save CV</button></form>
      {rows.length ? <ul className="space-y-2">{rows.map((row) => (
        <li key={String(row.id)} className="rounded-2xl bg-white p-3 dark:bg-white/5">
          {row.job_status === "published" ? <Link className="font-semibold" href={localePath(locale, `/jobs/${row.job_id}`)}>{String(row.title)}</Link> : <strong>{String(row.title)}</strong>}
          <p className="text-sm">{String(row.status)}{row.closing_date ? ` · Closes ${String(row.closing_date).slice(0, 10)}` : ""}</p>
        </li>
      ))}</ul> : <p>No applications yet.</p>}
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
  const rows = all<{ id: string; payment_status: string; order_status: string; side: string }>("SELECT id, payment_status, order_status, CASE WHEN buyer_id = ? THEN 'buyer' ELSE 'seller' END as side FROM marketplace_orders WHERE buyer_id = ? OR seller_id = ? ORDER BY created_at DESC", userId, userId, userId);
  if (!rows.length) {
    return (
      <div className="space-y-3">
        <p>Nothing here yet.</p>
        <p className="text-sm">
          <Link className="font-semibold" href={localePath(locale, "/account/seller")}>
            Open seller payout statement
          </Link>
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/account/seller")}>
          Open seller payout statement
        </Link>
      </p>
      <ul className="space-y-2">{rows.map((row) => (
        <li key={row.id} className="rounded-2xl bg-white p-3 dark:bg-white/5 space-y-2">
          <p>{row.side === "buyer" ? "You ordered" : "A customer ordered"} · {row.payment_status} · {row.order_status}</p>
          <p className="text-sm">Payment stays unpaid until the payment provider confirms it. This page cannot mark an order paid.</p>
          {row.side === "buyer" && row.payment_status === "unpaid" && row.order_status === "placed" ? (
            <div className="flex flex-wrap gap-2">
              <PaystackPayForm locale={locale} referenceType="order" referenceId={row.id} returnPath="/account/orders" />
              <form action={orderAction}><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="cancel" /><input type="hidden" name="id" value={row.id} /><button className={button}>Cancel unpaid order</button></form>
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
      ))}</ul>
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
  const products = all<{ id: string; title: string; status: string }>(
    "SELECT id, title, listing_status as status FROM products WHERE seller_id = ?",
    userId,
  );
  const properties = all<{ id: string; title: string; status: string }>(
    "SELECT id, title, status FROM properties WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC",
    userId,
  );
  const viewings = listOwnerViewingRequests(userId, 20);
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="font-serif text-2xl">Marketplace listings</h2>
        {products.length ? (
          <ul className="space-y-2">
            {products.map((row) => (
              <li key={row.id} className="rounded-2xl bg-white p-3 dark:bg-white/5">
                {row.title} · {row.status}
              </li>
            ))}
          </ul>
        ) : (
          <p>No marketplace products yet.</p>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="font-serif text-2xl">Property listings</h2>
        {properties.length ? (
          <ul className="space-y-2">
            {properties.map((row) => (
              <li key={row.id} className="rounded-2xl bg-white p-3 dark:bg-white/5">
                {row.title} · {row.status}
              </li>
            ))}
          </ul>
        ) : (
          <p>No property listings yet.</p>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="font-serif text-2xl">Viewing requests</h2>
        {viewings.length ? (
          <ul className="space-y-3">
            {viewings.map((row) => (
              <li key={row.id} className="rounded-2xl bg-white p-3 text-sm dark:bg-white/5">
                <p>
                  {row.property_title} · {row.status} · {row.requested_for}
                </p>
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
          <p>No viewing requests on your properties yet.</p>
        )}
      </section>
    </div>
  );
}

function JobAlerts({ locale, userId }: { locale: string; userId: string }) {
  const alerts = listJobAlerts(userId);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Save a keyword watch for vacancies. Matching published jobs notify you in-app.</p>
      <form action={jobAlertAction} className="flex flex-wrap gap-2">
        <HiddenLocale locale={locale} />
        <input type="hidden" name="return" value="/account/alerts" />
        <input type="hidden" name="intent" value="create" />
        <input name="query" required placeholder="Keywords, such as mining" className={control} />
        <button className={button}>Save job alert</button>
      </form>
      {alerts.length ? (
        <ul className="space-y-2">
          {alerts.map((alert) => (
            <li key={alert.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3 text-sm dark:bg-white/5">
              <span>
                {alert.query} · {alert.enabled ? "on" : "off"} · {alert.createdAt.slice(0, 10)}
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
        <p>No job alerts yet.</p>
      )}
    </div>
  );
}

function List({ sql, userId }: { sql: string; userId: string }) {
  const rows = all<Record<string, unknown>>(sql, userId);
  if (!rows.length) return <p>Nothing here yet.</p>;
  return <ul className="space-y-2">{rows.map((row) => <li key={String(row.id)} className="rounded-2xl bg-white p-3 dark:bg-white/5">{String(row.title)} · {String(row.status)}</li>)}</ul>;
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
  if (!rows.length) return <p>Nothing here yet.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.id} className="space-y-2 rounded-2xl bg-white p-3 dark:bg-white/5">
          <p>
            {row.title || row.course_id} · {row.enrolment_status}
            {row.price_cents != null && row.price_cents > 0 ? (
              <>
                {" "}
                · <Money cents={row.price_cents} />
              </>
            ) : null}
          </p>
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
          <p className="text-sm">No Google or Facebook sign-in is linked yet.</p>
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
            {!googleConfigured() && !facebookConfigured() ? (
              <p className="text-sm text-muted">Google and Facebook linking stay unavailable until provider credentials are configured on the server.</p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm">Set a password before linking or unlinking social sign-in when it is your only method.</p>
        )}
      </section>
    </div>
  );
}
