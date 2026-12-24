"use client"

import { Box, Button, CheckBox, Heading, Paragraph, Text } from "grommet"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useState } from "react"
import { CLINIC, practitioner, service } from "@/engine/clinic"
import { acceptOffer, declineOffer } from "@/engine/engine"
import { POLICY, POLICY_POINTS } from "@/engine/policy"
import { durationLabel, HOUR, timeLabel, whenLabel } from "@/engine/time"
import { Failed, Loading, money } from "@/components/ui"
import { useDemo } from "@/lib/demo"

export function OfferClient() {
  const { id } = useParams<{ id: string }>()
  const d = useDemo()
  const [agree, setAgree] = useState(false)
  const [err, setErr] = useState("")
  const [booked, setBooked] = useState<string | null>(null)
  if (d.failed) return <div className="wrap" style={{ paddingTop: 24 }}><Failed /></div>
  if (!d.ready) return <div className="wrap"><Loading /></div>
  const o = d.state!.offers.get(id)
  if (!o) return (
    <div className="wrap" style={{ paddingTop: 28 }}>
      <Heading level={1}>Offer not found</Heading>
      <Paragraph>Offers live in this browser&apos;s copy of the demo. <Link className="u" href="/demo">Go to the demo clock</Link>.</Paragraph>
    </div>
  )
  const e = d.state!.entries.get(o.entryId)!
  const svc = service(o.serviceId)
  const open = o.state === "open" && d.now <= o.expiresAt

  if (booked) return (
    <div className="wrap" style={{ paddingTop: 28 }}>
      <Box gap="small" width={{ max: "720px" }}>
        <Heading level={1} margin="none">It&apos;s yours</Heading>
        <Text size="20px" weight={700}>{whenLabel(o.slot.start)} with {practitioner(o.slot.practitionerId).name}</Text>
        <Text>{svc.deposit ? `${money(svc.deposit)} deposit paid (sandbox).` : ""} You&apos;re off the waitlist. A confirmation text is in the outbox.</Text>
        <Box direction="row" gap="small" wrap><Link className="btn-link primary" href={`/manage/${booked}`}>Manage or add to calendar</Link><Link className="btn-link" href="/demo">Back to the demo clock</Link></Box>
      </Box>
    </div>
  )

  return (
    <div className="wrap" style={{ paddingTop: 28, paddingBottom: 24 }}>
      <Box gap="medium" width={{ max: "720px" }}>
        <Box gap="xsmall">
          <Text size="15px" color="text-weak">For {e.client.name}, from the {CLINIC.name} waitlist</Text>
          <Heading level={1} margin="none">{open ? "A time opened up" : o.state === "accepted" ? "You took this time" : "This offer has ended"}</Heading>
          <Text size="20px" weight={700}>{whenLabel(o.slot.start)} with {practitioner(o.slot.practitionerId).name}</Text>
          <Text>{svc.name}, {svc.minutes} minutes, {money(svc.price)} including GST</Text>
        </Box>
        {open ? (
          <>
            <Box background="amber-bg" round="small" pad="medium">
              <Text>Held for you until <strong>{timeLabel(o.expiresAt)}</strong> ({durationLabel(o.expiresAt - d.now)} left on the demo clock). After that it goes to the next person on the list.</Text>
            </Box>
            <Box background="sand" round="14px" pad="medium" gap="xsmall">
              <Heading level={2} margin="none" size="small">Deposit and refund rules</Heading>
              <Text>{svc.deposit ? <>Taking this time needs a <strong>{money(svc.deposit)}</strong> deposit, part of the {money(svc.price)} price.</> : "No deposit for this treatment."} {o.slot.start - d.now < POLICY.freeCancelHours * HOUR ? `This time is less than ${POLICY.freeCancelHours} hours away, so it's inside the late-change window from the start.` : ""}</Text>
              <ul className="rules">{POLICY_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
            </Box>
            <CheckBox id="offer-agree" checked={agree} onChange={(ev) => setAgree(ev.target.checked)} label={`I accept the cancellation policy (version ${POLICY.version}).`} />
            {err && <Box background="coral-bg" pad="small" round="small" role="alert"><Text>{err}</Text></Box>}
            <Box direction="row" gap="small" wrap>
              <Button primary disabled={!agree} label={svc.deposit ? `Pay ${money(svc.deposit)} deposit (sandbox) and take it` : "Take this time"} onClick={() => {
                const r = d.act((s, now) => acceptOffer(s, o.id, now))
                if (!r.ok) { setErr(r.error); return }
                const b = r.events.find((x) => x.t === "booked")
                if (b && b.t === "booked") setBooked(b.appt.id)
              }} />
              <Button label="No thanks, pass it on" onClick={() => { const r = d.act((s, now) => declineOffer(s, o.id, now)); if (!r.ok) setErr(r.error) }} />
            </Box>
          </>
        ) : (
          <Paragraph margin="none">{o.state === "accepted" ? "This time is booked for you." : "The hold ran out or was passed on, so the time went to the next person who fits. You're still on the waitlist."} <Link className="u" href="/demo">Back to the demo clock</Link>.</Paragraph>
        )}
      </Box>
    </div>
  )
}
