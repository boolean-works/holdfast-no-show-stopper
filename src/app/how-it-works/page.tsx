import { Heading, Paragraph } from "grommet"
import type { Metadata } from "next"
import Link from "next/link"
import { POLICY } from "@/engine/policy"
import { SOURCES } from "@/content/sources"
import { CHECKED } from "@/lib/site"

export const metadata: Metadata = {
  title: "How it works",
  description: "The event log, the reminder ladder, the waitlist rules, how the dashboard counts, the Stripe adapter, the Australian rules it follows, and its limits.",
}

export default function HowPage() {
  return (
    <div className="wrap doc prose-a" style={{ paddingTop: 28, paddingBottom: 24 }}>
      <Heading level={1} margin={{ top: "none", bottom: "small" }}>How it works</Heading>
      <Paragraph margin="none">Holdfast is one engine with an append-only event log. The booking page, the client&apos;s links, the demo clock and the dashboard all read and write that one log.</Paragraph>

      <Heading level={2} size="small">The event log</Heading>
      <Paragraph>Every booking, deposit, reminder, confirmation, cancellation, offer, refund, arrival and no-show is an event with a timestamp. Current state is a fold over the log: replaying it from the start gives the same state, and a unit test checks that. Commands such as book, cancel or accept an offer check the rules against that state and either return new events or refuse with a plain reason.</Paragraph>

      <Heading level={2} size="small">The clock</Heading>
      <Paragraph>Reminders, hold expiries and deposit settlements are not cron jobs. They are worked out from the state: when the clock moves forward, the engine fires everything that fell due on the way, in time order, stamping each event with the moment it fell due. In production a scheduler moves the clock every minute. In the demo, the visitor moves it with the labelled demo clock.</Paragraph>

      <Heading level={2} size="small">The reminder ladder</Heading>
      <ul className="rules" style={{ marginLeft: "1.3rem" }}>
        <li>48 hours before: a reminder with confirm, move and cancel links, and the time free changes end.</li>
        <li>24 hours before: &quot;see you tomorrow&quot; if confirmed; otherwise a request to confirm, saying that changes from now on keep the deposit unless the time is refilled.</li>
        <li>2 hours before: the time, the suburb and the clinic&apos;s phone number.</li>
        <li>A rung that had already passed when the booking was made is skipped, and moving an appointment restarts the ladder.</li>
        <li>No message names the treatment. A unit test sends every kind of message for every treatment and fails if any treatment word appears.</li>
      </ul>

      <Heading level={2} size="small">The waitlist</Heading>
      <ul className="rules" style={{ marginLeft: "1.3rem" }}>
        <li>A cancelled or moved appointment frees its time. If that time is at least {POLICY.minOfferLeadHours} hours away, it&apos;s offered to the earliest-joined active entry whose treatment fits the length of the time, whose practitioner preference and date range match, and whose morning or afternoon preference fits.</li>
        <li>The offer holds the time for {POLICY.holdMinutes} minutes. While it&apos;s held, nobody else can book it online.</li>
        <li>Accept: the time is booked from the waitlist, the person leaves the list, and a late canceller&apos;s deposit is refunded. Decline or let the hold run out: the next person who fits gets an offer. Nobody left, or under {POLICY.minOfferLeadHours} hours to go: the time is released for normal booking.</li>
      </ul>

      <Heading level={2} size="small">Deposits</Heading>
      <Paragraph>A deposit is taken as a payment at booking, not held on the card: card holds usually expire within 7 days, and sooner on some networks, so a hold can&apos;t cover a booking two weeks out. Cancelling more than {POLICY.freeCancelHours} hours ahead refunds it. Cancelling later marks it as pending until the appointment time, when it&apos;s kept, unless the waitlist refilled the time, in which case it was already refunded. On arrival it comes off the bill. A no-show keeps it.</Paragraph>

      <Heading level={2} size="small">The dashboard</Heading>
      <Paragraph>Each number is a count or sum over events in the window, with the formula shown under the numbers on the <Link href="/dashboard">dashboard</Link>. The sample history behind it is 35 days of scripted bookings run through the same engine (the first week is warm-up). Outcomes are seeded random draws, labelled as such everywhere they appear.</Paragraph>

      <Heading level={2} size="small">Adapters</Heading>
      <ul className="rules" style={{ marginLeft: "1.3rem" }}>
        <li><strong>Stripe (deposits and refunds).</strong> Checkout Sessions in Australian dollars, refunds through the Refunds API, and a webhook that checks Stripe&apos;s signature before trusting anything. It switches on only when STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are set. Until then every deposit is a sandbox payment, labelled on the button. <em>Not yet tested against a Stripe account.</em></li>
        <li><strong>SMS and email.</strong> Not connected. Messages go to the on-screen outbox. A sender would plug in where messages are produced, and the demo never contacts a real number or address.</li>
        <li><strong>Calendar invites.</strong> Standard .ics files (RFC 5545) and a Google Calendar link. Built in, no account needed.</li>
      </ul>

      <Heading level={2} size="small">Australian rules it follows</Heading>
      <ul className="rules" style={{ marginLeft: "1.3rem" }}>
        <li><strong>Australian Consumer Law.</strong> Prices are single totals including GST. The deposit and cancellation terms are written down, shown before payment and accepted at booking. The deposit is kept small relative to the loss and refunded when the time is refilled, because a fee far above the business&apos;s real cost risks being an unfair contract term.</li>
        <li><strong>Australian Privacy Principles.</strong> A clinic that assesses skin is likely a health service provider, and those are covered by the Privacy Act at any turnover. Appointment details collected while providing a health service are health information, so texts and calendar invites never name the treatment, and the waitlist keeps only a name, a mobile number and preferences.</li>
        <li><strong>Spam Act.</strong> Reminders and offers for a time the client asked to be waitlisted for are factual messages. They carry no promotions, so they stay outside the rules for commercial messages. Marketing would need consent and an unsubscribe.</li>
        <li><strong>Advertising therapeutic goods.</strong> The sample menu has no prescription-only cosmetic injectables, which can&apos;t be advertised to the public, and the site has no testimonials or before-and-after photos.</li>
      </ul>

      <Heading level={2} size="small">Limits</Heading>
      <ul className="rules" style={{ marginLeft: "1.3rem" }}>
        <li>The demo keeps its state in your browser. A real clinic needs a database, a scheduler that moves the clock, staff logins, and signed, expiring links in place of the plain ids the demo uses.</li>
        <li>No clinical notes, consent forms or treatment records. This is the booking layer only.</li>
        <li>The sample clinic, its staff and its clients are fictional. Phone numbers are ones the ACMA reserves for fiction, and emails use example.com.</li>
        <li>Nothing here is legal advice. Check the policy with someone qualified before using it.</li>
      </ul>

      <Heading level={2} size="small" id="sources">Sources</Heading>
      <Paragraph margin={{ top: "none" }}>Checked {CHECKED}.</Paragraph>
      <ol className="rules" style={{ marginLeft: "1.3rem" }}>
        {SOURCES.map((s) => <li key={s.id}><a href={s.url} rel="noopener noreferrer">{s.title}</a>. {s.note}</li>)}
      </ol>
    </div>
  )
}
