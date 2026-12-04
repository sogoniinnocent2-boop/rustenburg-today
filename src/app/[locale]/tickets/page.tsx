import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { HiddenLocale, Money, Notice, PageIntro, When, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { PaymentGateNotice, PaystackPayForm } from "@/components/paystack-pay";
import { publishedTickets } from "@/server/discover";
import { listMyTickets, listMyUnpaidTicketOrders, organiserEventReport } from "@/server/platform";
import { ticketOrderAction, ticketPromoAction, ticketScanAction, ticketTypeAction, complimentaryAction } from "@/server/actions";
import { currentUser } from "@/server/session";
import { hasPermission } from "@/server/permissions";
import { effectivePaymentMode, estimateNetAfterFee, platformFeeSummary } from "@/server/payments";
import { all } from "@/server/db";

export default async function TicketsPage({ params, searchParams }: { params: Promise<{ locale: string }> ; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  const mine = user ? listMyTickets(user.id) : [];
  const unpaidOrders = user ? listMyUnpaidTicketOrders(user.id) : [];
  const canScan = user ? hasPermission(user.id, "tickets.scan") : false;
  const canManage = user ? hasPermission(user.id, "tickets.manage") : false;
  const payments = effectivePaymentMode();
  const fees = platformFeeSummary();
  const feeCopy =
    fees.ticketServiceFeeBps > 0
      ? `Platform ticket service fee is ${fees.ticketServiceFeePercent}% (${fees.ticketServiceFeeBps} bps) of verified paid gross — recorded as an owed payout stub, not an automatic bank transfer.`
      : "No platform ticket service fee is configured (0 bps). Organiser owed payout net equals verified paid gross until an admin sets ticket_service_fee_bps.";
  const owned = canManage && user ? all<{ id: string; title: string }>("SELECT id, title FROM events WHERE organiser_id = ? AND deleted_at IS NULL ORDER BY start_at DESC", user.id) : [];
  const organiserTicketTypes =
    canManage && user
      ? all<{ id: string; ticket_type: string; event_title: string }>(
          `SELECT t.id, t.ticket_type, e.title as event_title
           FROM event_tickets t JOIN events e ON e.id = t.event_id
           WHERE e.organiser_id = ? AND e.deleted_at IS NULL
           ORDER BY e.start_at DESC, t.ticket_type`,
          user.id,
        )
      : [];
  const organiserReports = canManage && user ? owned.map((event) => organiserEventReport(user, event.id)) : [];
  const rows = publishedTickets();
  const events = new Map<string, { title: string; slug: string; venue: string; start: string; ticketUrl: string; tickets: Array<Record<string, unknown>> }>();
  for (const row of rows) {
    const id = String(row.id);
    const current = events.get(id) || { title: String(row.title), slug: String(row.slug), venue: String(row.venue || ""), start: String(row.start_at || ""), ticketUrl: String(row.ticket_url || ""), tickets: [] };
    if (row.ticket_id) current.tickets.push(row);
    events.set(id, current);
  }
  const list = [...events.values()];
  return (
    <div className="surface-dashboard space-y-6 p-4 md:p-6">
      <PageIntro locale={locale} kicker={t(locale, "nav.tickets")} title="Find your experience. Book your place." summary={`Published events and the ticket types their organisers have listed. The server calculates the total from the listed price. ${feeCopy} A free ticket is issued straight away. A priced ticket stays unpaid until a signed payment arrives. Unpaid holds release after 15 minutes.`} />
      <Notice error={query.error} notice={query.notice === "issued" ? "Your free ticket is issued. The code is listed below." : query.notice === "unpaid" ? "This reservation is unpaid. A priced ticket is issued only after a signed payment." : query.notice} />
      <PaymentGateNotice />
      <div className="flex flex-wrap gap-2">
        <StatusPill tone={payments === "live" ? "accent" : "warn"}>Payment mode: {payments}</StatusPill>
        {user ? <StatusPill tone={mine.length ? "brand" : "neutral"}>{mine.length} issued ticket{mine.length === 1 ? "" : "s"}</StatusPill> : null}
        {user && unpaidOrders.length ? <StatusPill tone="warn">{unpaidOrders.length} unpaid hold{unpaidOrders.length === 1 ? "" : "s"}</StatusPill> : null}
      </div>
      {user ? null : (
        <p className="text-sm">
          <Link className="font-semibold text-emerald" href={localePath(locale, "/auth/sign-in?next=/tickets")}>Sign in</Link> to reserve a ticket, or{" "}
          <Link className="font-semibold text-emerald" href={localePath(locale, "/auth/sign-up")}>create an account</Link>.
        </p>
      )}
      {user && unpaidOrders.length ? (
        <section className="glass-card space-y-3 p-4">
          <SectionHeading title="Unpaid reservations" as="h2" summary="An unpaid hold is not a ticket. Pay with Paystack only when the provider is enabled; confirmation happens after provider verification." />
          {unpaidOrders.map((order) => (
            <div key={String(order.id)} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p>
                {String(order.title)} · {String(order.ticket_type)} · qty {Number(order.quantity)} · <Money cents={Number(order.amount_cents)} />{" "}
                <StatusPill tone="warn">unpaid</StatusPill>
              </p>
              <PaystackPayForm locale={locale} referenceType="ticket" referenceId={String(order.id)} returnPath="/tickets" />
            </div>
          ))}
        </section>
      ) : null}
      {user ? (
        <section className="glass-card space-y-3 p-4">
          <SectionHeading title="Your tickets" as="h2" summary="Issued tickets from issued_tickets for this account. Unpaid holds never appear here." />
          {mine.length ? (
            mine.map((ticket) => {
              const code = String(ticket.code);
              const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(code)}`;
              return (
                <div key={code} className="flex flex-wrap items-start gap-4 text-sm">
                  {ticket.status === "issued" ? (
                    // External QR helper — no offline scanner claim beyond existing scanTicket.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrSrc} alt={`QR for ticket ${code}`} width={160} height={160} className="rounded-lg border bg-white p-1" />
                  ) : null}
                  <div className="space-y-1">
                    <p>
                      {String(ticket.title)}
                      {ticket.venue ? ` · ${ticket.venue}` : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <StatusPill tone={ticket.status === "issued" ? "accent" : "warn"}>{String(ticket.status)}</StatusPill>
                      <StatusPill tone={String(ticket.payment_status) === "paid" || String(ticket.payment_status) === "free" ? "brand" : "neutral"}>
                        {String(ticket.payment_status)}
                      </StatusPill>
                    </div>
                    <p className="font-mono text-base tracking-wide">{code}</p>
                    {ticket.status === "issued" ? (
                      <form action={ticketScanAction} className="mt-1 flex flex-wrap gap-2">
                        <HiddenLocale locale={locale} />
                        <input type="hidden" name="intent" value="refund" />
                        <input type="hidden" name="code" value={code} />
                        <input name="reason" required placeholder="Why you are asking for a refund" className={control} />
                        <button className={button}>Request refund</button>
                      </form>
                    ) : null}
                  </div>
                </div>
              );
            })
          ) : (
            <EmptyState
              locale={locale}
              title="No issued tickets yet"
              hint="An unpaid reservation is not a ticket. Free tickets issue immediately; priced tickets appear here only after verified payment."
            />
          )}
          {canScan ? (
            <form action={ticketScanAction} className="flex flex-wrap gap-2">
              <HiddenLocale locale={locale} />
              <input name="code" placeholder="Ticket code" className={control} />
              <input name="event" placeholder="Event id, optional" className={control} />
              <button className={button}>Check in</button>
            </form>
          ) : null}
        </section>
      ) : null}
      <SectionHeading title="Published events" as="h2" summary="Ticket types listed by organisers on published events." />
      {list.length ? (
        <div className="space-y-4">
          {list.map((event) => (
            <article key={event.slug} className="glass-card p-5">
              <p className="text-sm text-emerald"><When locale={locale} value={event.start} />{event.venue ? ` · ${event.venue}` : ""}</p>
              <h2 className="mt-1 font-serif text-3xl text-forest"><Link href={localePath(locale, `/events/${event.slug}`)}>{event.title}</Link></h2>
              {event.tickets.length ? (
                <ul className="mt-3 space-y-2">
                  {event.tickets.map((ticket) => {
                    const capacity = Number(ticket.capacity || 0);
                    const reserved = Number(ticket.reserved_count || 0);
                    return (
                      <li key={String(ticket.ticket_id)} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/60 px-3 py-2 text-sm">
                        <span>{String(ticket.ticket_type)}</span>
                        <span><Money cents={Number(ticket.price_cents || 0)} />{capacity ? ` · ${Math.max(capacity - reserved, 0)} listed as available` : ""}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="mt-3 text-sm text-muted">No ticket types have been listed for this event yet.</p>}
              <Link className="mt-3 inline-block text-sm font-semibold" href={localePath(locale, `/events/${event.slug}`)}>Open event</Link>
              {user && event.tickets.length ? (
                <form action={ticketOrderAction} className="mt-3 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <select name="ticket" className="rounded-full border px-3 py-2">{event.tickets.map((ticket) => <option key={String(ticket.ticket_id)} value={String(ticket.ticket_id)}>{String(ticket.ticket_type)}</option>)}</select>
                  <input name="quantity" type="number" min={1} max={8} defaultValue={1} title="Group bookings are limited to 8 tickets" aria-label="Quantity, max group size 8" className="w-20 rounded-full border px-3 py-2" />
                  <input name="group_name" placeholder="Group name (optional)" className="w-44 rounded-full border px-3 py-2" autoComplete="off" />
                  {event.tickets.some((ticket) => Number(ticket.price_cents || 0) > 0) ? (
                    <input name="promo" placeholder="Promo code" className="w-36 rounded-full border px-3 py-2" autoComplete="off" />
                  ) : null}
                  <button className="rounded-full bg-forest px-3 py-2 text-sm text-cloud">{event.tickets.every((ticket) => Number(ticket.price_cents || 0) === 0) ? "Get free ticket" : "Reserve"}</button>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          locale={locale}
          title="No ticketed events yet"
          hint="When organisers publish events with ticket types, they appear here for reservation and QR check-in."
          createHref="/events/new"
          createLabel="Create an event"
        />
      )}
      {canManage && owned.length ? (
        <section className="glass-card space-y-4 p-4">
          <SectionHeading title="Organiser desk" as="h2" summary="Sales figures come from ticket_orders and issued_tickets for events you own. Complimentary issues use existing ticket types only." />
          <div className="flex flex-wrap gap-2">
            <StatusPill tone="brand">{owned.length} event{owned.length === 1 ? "" : "s"}</StatusPill>
            <StatusPill tone={organiserTicketTypes.length ? "champagne" : "warn"}>
              {organiserTicketTypes.length} ticket type{organiserTicketTypes.length === 1 ? "" : "s"}
            </StatusPill>
          </div>
          {organiserReports.length ? (
            <div className="space-y-4 text-sm">
              <SectionHeading title="Sales and attendance" as="h3" summary="Verified paid/complimentary totals only — unpaid holds are listed separately and are not sold tickets." />
              {organiserReports.map((report) => (
                <div key={report.eventId} className="space-y-2 rounded-2xl bg-white/60 p-3">
                  <p className="font-semibold">{report.title}</p>
                  <p>
                    Sold/paid {report.soldPaid} · Checked in {report.checkedIn} · Refund requested {report.refundRequested} · Unpaid holds {report.unpaidHolds} · Gross paid <Money cents={report.grossPaidCents} /> · Owed payout net <Money cents={report.owedPayoutNetCents} />
                  </p>
                  <p className="text-xs text-muted">
                    Fee at {fees.ticketServiceFeeBps} bps on gross ≈ <Money cents={estimateNetAfterFee(report.grossPaidCents, fees.ticketServiceFeeBps).feeCents} /> platform / estimated net{" "}
                    <Money cents={estimateNetAfterFee(report.grossPaidCents, fees.ticketServiceFeeBps).netCents} />. Owed payout net is a ledger stub for offline bank settlement — not an automatic Paystack Transfer.
                  </p>
                  {report.ticketTypes.length ? (
                    <ul className="space-y-1">
                      {report.ticketTypes.map((row) => (
                        <li key={row.ticketId}>
                          {row.ticketType}: sold/paid {row.soldPaid} · checked in {row.checkedIn} · refund requested {row.refundRequested} · unpaid holds {row.unpaidHolds} · gross <Money cents={row.grossPaidCents} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState locale={locale} title="No ticket types listed yet" hint="Add a ticket type below before issuing complimentary tickets or collecting reservations." />
                  )}
                </div>
              ))}
            </div>
          ) : null}
          <form action={ticketTypeAction} className="grid gap-2">
            <SectionHeading title="Add ticket type" as="h3" summary="Creates a type on one of your events. Price stays in rands; free types issue immediately." />
            <HiddenLocale locale={locale} />
            <select name="event" className={control}>{owned.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>
            <input name="name" required placeholder="e.g. General, VIP, or Early bird" className={control} />
            <input name="price" placeholder="Price in rands, such as 150.00" className={control} />
            <input name="capacity" type="number" min={0} placeholder="Capacity" className={control} />
            <input name="sales_start" type="datetime-local" placeholder="Sales start (optional early bird)" className={control} title="Sales open at" />
            <input name="sales_end" type="datetime-local" placeholder="Sales end (optional)" className={control} title="Sales close at" />
            <p className="text-xs text-muted">Free-form name — suggested categories: General, VIP, Early bird. Optional sales window for early-bird or timed types; leave blank for always-on sales.</p>
            <button className={button}>Add ticket type</button>
          </form>
          <form action={complimentaryAction} className="grid gap-2">
            <SectionHeading title="Issue complimentary" as="h3" summary="Issues against an existing ticket type for a registered account email. Requires a written reason." />
            <HiddenLocale locale={locale} />
            {organiserTicketTypes.length ? (
              <select name="ticket" required className={control}>
                {organiserTicketTypes.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.event_title} · {row.ticket_type}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm text-muted">Add a ticket type first — complimentary issues need an existing type.</p>
            )}
            <input name="email" type="email" required placeholder="Recipient account email" className={control} />
            <input name="quantity" type="number" min={1} max={8} defaultValue={1} className={control} />
            <input name="reason" required placeholder="Why this ticket is complimentary" className={control} />
            <button className={button} disabled={!organiserTicketTypes.length}>Issue complimentary</button>
          </form>
          <form action={ticketPromoAction} className="grid gap-2">
            <SectionHeading title="Promo code" as="h3" summary="Optional percent or fixed rand discount on priced ticket types for one event." />
            <HiddenLocale locale={locale} />
            <select name="event" className={control}>{owned.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>
            <input name="code" required placeholder="Code, such as EARLYBIRD" className={control} />
            <input name="percent" type="number" min={1} max={90} placeholder="Percent off 1–90 (or leave blank)" className={control} />
            <input name="amount" placeholder="Fixed amount off in rands, such as 20.00" className={control} />
            <input name="max" type="number" min={1} placeholder="Max uses, optional" className={control} />
            <input name="starts" type="datetime-local" className={control} />
            <input name="ends" type="datetime-local" className={control} />
            <button className={button}>Add promo code</button>
          </form>
        </section>
      ) : canManage && user ? (
        <EmptyState
          locale={locale}
          title="No events to manage yet"
          hint="Create and publish an event you organise, then add ticket types here."
          createHref="/events/new"
          createLabel="Create an event"
        />
      ) : null}
    </div>
  );
}
