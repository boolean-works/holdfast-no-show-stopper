import { Heading, Paragraph } from "grommet"
import type { Metadata } from "next"
import Link from "next/link"
import { CLINIC, SERVICES } from "@/engine/clinic"
import { POLICY, POLICY_POINTS } from "@/engine/policy"

export const metadata: Metadata = {
  title: "Cancellation and deposit policy",
  description: "The sample clinic's written policy, accepted at booking: deposits, the 24-hour free-change window, refunds when the waitlist refills a time.",
}

export default function PolicyPage() {
  return (
    <div className="wrap doc prose-a" style={{ paddingTop: 28, paddingBottom: 24 }}>
      <p className="label-sample" style={{ margin: 0 }}>Sample clinic policy</p>
      <Heading level={1} margin={{ top: "small", bottom: "small" }}>Cancellation and deposit policy</Heading>
      <Paragraph margin="none">{CLINIC.name}, {CLINIC.suburb}, {CLINIC.city}. Version {POLICY.version}. Clients tick this policy before booking, and the booking records the version they accepted.</Paragraph>
      <Heading level={2} size="small">The policy</Heading>
      <ol className="rules" style={{ marginLeft: "1.3rem" }}>{POLICY_POINTS.map((p) => <li key={p}>{p}</li>)}</ol>
      <Heading level={2} size="small">Prices and deposits</Heading>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Treatments, prices and deposits">
        <table className="tbl">
          <caption className="sr-only">Treatments, prices and deposits</caption>
          <thead><tr><th scope="col">Treatment</th><th scope="col">Length</th><th scope="col">Price (incl. GST)</th><th scope="col">Deposit</th><th scope="col">Share of price</th></tr></thead>
          <tbody>
            {SERVICES.map((s) => (
              <tr key={s.id}><th scope="row">{s.name}</th><td>{s.minutes} min</td><td>${s.price}</td><td>{s.deposit ? `$${s.deposit}` : "None"}</td><td>{s.deposit ? `${Math.round((s.deposit / s.price) * 100)}%` : "–"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <Heading level={2} size="small">The timings</Heading>
      <ul className="rules" style={{ marginLeft: "1.3rem" }}>
        <li>Reminders go out {POLICY.reminders.map((r) => r.label).join(", ")}. A booking made inside one of those points skips it.</li>
        <li>Free changes up to {POLICY.freeCancelHours} hours before. After that, appointments can still be cancelled online, but can&apos;t be moved online.</li>
        <li>A freed time is offered to the waitlist only when it&apos;s at least {POLICY.minOfferLeadHours} hours away. Each offer is held for {POLICY.holdMinutes} minutes.</li>
        <li>A late cancellation&apos;s deposit is settled when the appointment time arrives: refunded if the time was refilled, kept if not.</li>
      </ul>
      <Heading level={2} size="small">Why the numbers are what they are</Heading>
      <Paragraph>
        An empty appointment costs the clinic the practitioner&apos;s paid time, which can&apos;t be resold at a few hours&apos; notice. The deposit is about a quarter of the price: well below that loss, and never charged on top of the price. The ACCC warns that cancellation fees far above a business&apos;s actual cost of the cancellation are likely to be unfair contract terms, which carry penalties since 9 November 2023. Refunding whenever the waitlist refills the time means the clinic never keeps a deposit for an appointment it didn&apos;t lose.
      </Paragraph>
      <Paragraph>This is a sample policy for a fictional business, not legal advice. Sources are on <Link href="/how-it-works#sources">How it works</Link>.</Paragraph>
    </div>
  )
}
