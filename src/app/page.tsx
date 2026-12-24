import { Box, Heading, Paragraph, Text } from "grommet"
import type { Metadata } from "next"
import Link from "next/link"
import { CLINIC } from "@/engine/clinic"
import { POLICY } from "@/engine/policy"
import { sample } from "@/lib/sample"

export const metadata: Metadata = {
  title: { absolute: "Holdfast · Fewer empty appointments: deposits, reminders and a waitlist that refills" },
  alternates: { canonical: "/" },
}

const AUD = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 })
const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`

export default function Home() {
  const { st } = sample()
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <Box gap="medium">
            <Text weight={700} color="kelp" size="16px">No-show stopper for appointment businesses</Text>
            <Heading level={1} margin="none" size="large">Fewer empty appointments.</Heading>
            <Paragraph margin="none" size="large">
              Holdfast takes a deposit at booking, sends a 48, 24 and 2-hour reminder ladder with one-tap confirm, and offers every cancelled time to the waitlist with a {POLICY.holdMinutes}-minute hold. The first to accept gets it.
            </Paragraph>
            <div className="cta-row">
              <Link className="btn-link primary" href="/demo">Run the demo clock</Link>
              <Link className="btn-link" href="/book">Book as a client</Link>
              <Link className="btn-link" href="/dashboard">See the dashboard</Link>
            </div>
          </Box>
          <section className="card hero-card" aria-labelledby="sample-h">
            <Heading level={2} size="small" margin={{ top: "none", bottom: "xsmall" }} id="sample-h">{CLINIC.name}, last four weeks</Heading>
            <Text size="15px" color="text-weak">A fictional Melbourne skin clinic run through the engine.</Text>
            <dl className="kpis">
              <div><dt>No-show rate</dt><dd>{pct(st.noShowRate)}</dd></div>
              <div><dt>Freed times refilled</dt><dd>{st.refilled} of {st.freed}</dd></div>
              <div><dt>Refilled from the waitlist</dt><dd>{AUD.format(st.refilledValue)}</dd></div>
              <div><dt>Deposits held now</dt><dd>{AUD.format(st.deposits.heldNow)}</dd></div>
            </dl>
            <p className="fine">Sample history: scripted bookings run through the same engine as the demo. Who cancels, confirms or misses an appointment is a seeded random draw, not real clinic data. <Link className="u" href="/dashboard">How each number is counted</Link>.</p>
          </section>
        </div>
      </section>

      <section className="wrap section" aria-labelledby="three-h">
        <Heading level={2} margin={{ top: "none", bottom: "medium" }} id="three-h">Three things that keep the diary full</Heading>
        <div className="three">
          <article className="card">
            <Heading level={3} margin={{ top: "none", bottom: "small" }}>A deposit, with the rules up front</Heading>
            <Paragraph margin="none">The deposit is part of the price. The client sees the refund rules before paying and ticks the written policy. A late cancellation or no-show keeps the deposit and never more. If the waitlist refills the time, the deposit is refunded in full.</Paragraph>
          </article>
          <article className="card">
            <Heading level={3} margin={{ top: "none", bottom: "small" }}>A reminder ladder</Heading>
            <Paragraph margin="none">At 48 hours: confirm, or change for free. At 24 hours: the last free-change point. At 2 hours: see you soon. One tap to confirm, move or cancel, and a calendar invite. No text ever names the treatment.</Paragraph>
          </article>
          <article className="card">
            <Heading level={3} margin={{ top: "none", bottom: "small" }}>A waitlist that refills</Heading>
            <Paragraph margin="none">A cancelled time goes to the first person on the waitlist whose treatment, practitioner, dates and time of day fit. They have {POLICY.holdMinutes} minutes to take it, then it moves to the next person. With under {POLICY.minOfferLeadHours} hours to go, the time is released instead.</Paragraph>
          </article>
        </div>
      </section>

      <section className="band">
        <div className="wrap section">
          <Heading level={2} margin={{ top: "none", bottom: "small" }}>Numbers the owner can check</Heading>
          <Paragraph margin={{ top: "none", bottom: "medium" }}>
            Every booking, reminder, offer, refund and no-show is an event in one log. The dashboard counts those events and shows each formula beside its number, so the no-show rate, refilled slots and deposits held can be traced back to what happened.
          </Paragraph>
          <Link className="btn-link" href="/dashboard">Open the dashboard</Link>
        </div>
      </section>

      <section className="wrap section prose-a" aria-labelledby="au-h">
        <Heading level={2} margin={{ top: "none", bottom: "medium" }} id="au-h">Built for Australian clinics</Heading>
        <ul className="ticks">
          <li><strong>One price, GST in.</strong> Every price is the single total the Australian Consumer Law requires.</li>
          <li><strong>A deposit sized to the real loss.</strong> About a quarter of the price, well under what an empty appointment costs, and refunded whenever the time is refilled. Cancellation fees far above the business&apos;s cost risk being unfair contract terms, which carry penalties.</li>
          <li><strong>Reminders that stay factual.</strong> No offers in them, so they remain transactional messages under the Spam Act.</li>
          <li><strong>No treatment in a text or calendar invite.</strong> For a health service, appointment details are health information under the Australian Privacy Principles.</li>
          <li><strong>A menu that can be advertised.</strong> The sample clinic lists no prescription-only injectables.</li>
        </ul>
        <Paragraph margin={{ top: "small" }}>Sources and the date they were checked are on <Link href="/how-it-works">How it works</Link>.</Paragraph>
      </section>
    </>
  )
}
