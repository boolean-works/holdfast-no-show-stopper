# Holdfast: no-show stopper

**Fewer empty appointments.** Holdfast is a booking layer for appointment businesses such as skin clinics, medspas, physios and salons. It takes a deposit at booking and shows the refund rules before payment. It sends a 48, 24 and 2-hour reminder ladder with one-tap confirm, move and cancel links. It offers every cancelled time to the waitlist with a 30-minute hold, and the first person to accept gets it. A dashboard shows the no-show rate, refilled slots and deposits held, all counted from one event log.

**Live demo:** https://holdfast-no-show-stopper.vercel.app

![Holdfast: a late cancellation goes straight to the waitlist with a 30-minute hold](screenshots/cover.png)

> **Sample business.** Tidewell Skin Clinic (Richmond, Melbourne) is fictional, and so are its staff and clients. Phone numbers are ones the ACMA reserves for fiction, and emails use example.com. The dashboard's sample history is scripted bookings run through the real engine. Who cancels, confirms or misses an appointment is a seeded random draw, not data from a real clinic, and every page that shows those numbers says so.

## Who it's for and what it saves

An empty appointment is paid practitioner time that can't be resold at short notice. Holdfast attacks that in three ways:

1. **Deposits with written rules.** The deposit is part of the price, about a quarter of it. The client sees the refund rules before paying and ticks the policy, and the booking records the policy version. A late cancellation or no-show keeps the deposit and never more. If the waitlist refills the time, the deposit is refunded in full.
2. **A reminder ladder.** At 48 h: confirm, or change for free. At 24 h: the last free-change point (or "see you tomorrow" if already confirmed). At 2 h: the time, the suburb and the clinic's phone number. Every message has one-tap links, and the booking has a calendar invite (.ics and Google Calendar).
3. **A waitlist that refills.** A freed time goes to the earliest-joined entry whose treatment fits the length of the time and whose practitioner, date range and morning or afternoon preference all match. It's held for 30 minutes, and while it's held nobody else can book it. Decline, or let the hold run out, and the next person who fits gets the offer. With under 2 hours to go, the time is released instead.

## Try it

- **/demo** has a labelled **demo clock** (+30 min, +2 hours, +1 day, Next event). Cancel one of today's appointments as the client and watch the offer go out, then take it from the outbox, or let the hold run out and see it move to the next person. The front desk marks arrivals and no-shows. The outbox shows every text, and none is ever sent. The event log is what the dashboard counts.
- **/book** walks through treatment, time and details, then the deposit and refund rules, then the policy tick, then a sandbox payment and the calendar invite.
- **/dashboard** shows the four weeks of sample history. Once you've used the demo clock, it includes your actions too.
- **/policy** and **/how-it-works** cover the written policy, the engine, the adapters, the Australian rules and the limits.

## How it works

- **One append-only event log.** The event types are booked, deposit_paid, reminder_sent, confirmed, rescheduled, cancelled, deposit_refunded, deposit_forfeited, deposit_applied, attended, no_show, waitlist_joined, waitlist_left, offer_sent, offer_accepted, offer_declined, offer_expired, slot_released and message. State is a fold over the log (`src/engine/engine.ts`), and a unit test checks that replaying the log reproduces the state.
- **Commands** (book, confirm, cancel, reschedule, markOutcome, joinWaitlist, acceptOffer, declineOffer) check the rules against the state and either return events or refuse with a plain sentence.
- **The clock.** `advance(state, to)` fires everything that falls due on the way, in time order, and stamps each event with the moment it fell due. That covers reminders, hold expiries, the next offer and late-cancel deposit settlement. In production a scheduler calls it every minute. In the demo the visitor does.
- **The dashboard** (`src/engine/stats.ts`) only counts events: no-show rate = no_show ÷ (attended + no_show); refilled = offer_accepted; freed = times offered or released at least 2 h ahead; deposits kept and refunded = sums of those events; deposits held = deposits on future bookings at the end of the window. The formulas are on the page.
- **The sample history** (`src/engine/seed.ts`) is 35 days of scripted bookings run through the same commands, using a seeded mulberry32 generator, with the first week as warm-up. It's built once on the server and served as a static `/sample-history.json` (about 70 KB compressed). The browser folds it, adds the visitor's own events from localStorage, and replays them.

## Run it

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm test:unit           # engine, stats, calendar invite, Stripe signature
pnpm build && pnpm test:e2e   # Playwright, desktop and mobile, against next start
BASE_URL=https://holdfast-no-show-stopper.vercel.app pnpm test:e2e   # against the live site
BASE_URL=... pnpm shots  # screenshots and the Upwork images
```

Node 24, pnpm 12, Next.js 16 (App Router, Cache Components), React 19, TypeScript strict, Tailwind v4, **Grommet** (with styled-components SSR), zod.

## Environment variables

None are needed for the demo.

| Variable | What it turns on |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe Checkout for deposits (AUD), session checks, refunds |
| `STRIPE_WEBHOOK_SECRET` | `/api/stripe/webhook`, which verifies `Stripe-Signature` on the raw body |
| `HOLDFAST_ADMIN_TOKEN` | `/api/deposit/refund` (back office only: header `x-holdfast-admin`) |

## Adapters

| Adapter | State |
|---|---|
| **Stripe** (Checkout Session in AUD, Refunds API, webhook signature check) | **Unverified.** Built against Stripe's REST API, but not run against a Stripe account. The webhook signature check is unit-tested. Off unless the keys are set, and the live demo runs in sandbox, labelled on the pay button. |
| **SMS / email** | **Not built.** Messages go to the on-screen outbox. The demo never contacts a phone number or email address. |
| **Calendar** | Built in: RFC 5545 `.ics` from `/api/ics` (stateless, every string comes from constants) and a Google Calendar link. |

The deposit is taken as a payment and refunded, not held on the card. Card authorisations usually last 7 days, and some networks allow less, so a hold can't cover a booking two weeks away.

## Guardrails

- The deposit and refund rules are shown before any payment button, on both booking and waitlist offers. Booking needs the policy ticked, and the engine refuses a booking without it.
- The deposit is the most a client can lose. It's refunded on early cancellation, on clinic cancellation and whenever the waitlist refills the time.
- **No health details in messages.** Texts and calendar invites say "Appointment at Tidewell Skin Clinic" and never name the treatment. A unit test sends every message type for every treatment and fails on any treatment word.
- Every public endpoint is rate-limited, in memory per instance. `/api/ics` accepts only an appointment id, two timestamps within range and a known practitioner id. The refund endpoint needs an admin token, and Stripe routes return 409 or 404 when Stripe is off.
- Offer and manage pages are noindex and disallowed in robots.txt. In production they need signed, expiring links in place of the demo's plain ids.

## Australian rules (notes, not legal advice)

**Australian Consumer Law**
- Prices are single totals including GST (ACL s48; ACCC component pricing guidance).
- The cancellation terms are written down, shown before payment and accepted at booking.
- The ACCC says cancellation fees should reflect the business's reasonable costs. It treats fees far above the cost of the cancellation as likely unfair contract terms, and unfair terms in standard form contracts have carried penalties since 9 November 2023. Holdfast keeps the deposit at about 25% of the price, well under the loss from an empty appointment, and refunds it whenever the time is refilled.
- The ACCC's travel and accommodation guide suggests deposits above 10% need a loss that justifies them. An unfillable appointment loses its whole fee.

**Australian Privacy Principles**
- A clinic that assesses skin is likely a health service provider. The Privacy Act covers those at any turnover.
- Personal information collected while providing a health service, including appointment and billing details, is health information (Privacy Act ss 6FA and 6FB; OAIC guidance). So messages and invites carry no treatment, and the waitlist keeps only a name, a mobile number and preferences.
- A real deployment also needs a privacy policy, collection notices, access and correction, and secure storage.

**Spam Act 2003**
- Reminders, and offers for a time the client asked to be waitlisted for, are purely factual messages with no promotions, so they don't need consent or an unsubscribe.
- Marketing messages would need both, and must be kept out of these templates.

**Advertising**
- The sample menu lists only treatments that can be advertised.
- Prescription-only cosmetic injectables can't be advertised to the public (TGA). Ahpra's guidelines for higher-risk cosmetic procedures, in force since 2 September 2025, ban testimonials for them. The site has no testimonials and no before-and-after photos.

Sources are listed on `/how-it-works#sources`, all checked 24 December 2026. The ACCC, OAIC, ACMA and TGA pages refuse automated fetches (HTTP 403), so their wording was confirmed from search-engine extracts of those exact pages. The section headings of the Acts were confirmed on the Federal Register of Legislation, and the Ahpra and Stripe pages were read directly.

## Limits

- The demo keeps its state in your browser. A real clinic needs:
  - a database
  - a scheduler that moves the clock
  - staff logins
  - a slot hold while the client is in Stripe Checkout
  - an SMS or email sender behind an adapter
- It handles booking only, with no clinical notes, consent forms or treatment records.
- The waitlist matches one treatment per entry, and doesn't split a long freed time between two short bookings.

## Testing

- Unit tests (`pnpm test:unit`, node:test via tsx): **26 passing**. They cover booking rules, free slots, DST, the reminder ladder and rung skipping, early and late cancellation, refill refunds, no-shows, rescheduling, waitlist order, holds, expiry, decline, too-late release, the no-treatment-in-messages check, the fold replay, the .ics format and line folding, sample determinism and fictional contact data, dashboard reconciliation with the log, and Stripe webhook signatures.
- Playwright (`pnpm test:e2e`, desktop and Pixel 7): **26 passing locally and 26 against the live site**. Each public page loads, fits at mobile width, has 44px tap targets and passes axe-core (WCAG 2.2 AA plus structural rules). The flows tested are: a booking with rules shown before payment, the policy tick and the confirmation landing in the outbox without the treatment; a late cancellation, then an offer, then acceptance, then a refund; a hold running out and moving to the next person, then a reset; the next-event clock firing reminders; the dashboard updating after a no-show; and API input checks.
- Lighthouse (mobile, live site, 24 December 2026): **100 / 100 / 100 / 100** on all six public pages (`/`, `/book`, `/demo`, `/dashboard`, `/policy`, `/how-it-works`). On the first run `/book` and `/demo` scored 99 for performance (total blocking time of 60 ms and 100 ms while the sample history loads), then 100 on a re-run.

---

Holdfast is a Boolean Works product · [booleanworks.com](https://booleanworks.com)
