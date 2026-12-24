"use client"

import { Box, Button, Heading, Paragraph, Select, Tab, Tabs, Text, TextInput } from "grommet"
import Link from "next/link"
import { useMemo, useState } from "react"
import { SERVICES, practitioner, service } from "@/engine/clinic"
import { agenda, cancel, isActive, joinWaitlist, markOutcome, nextAt, type Appt } from "@/engine/engine"
import { cancelOutcome, POLICY } from "@/engine/policy"
import { addLocalDays, dayLabel, dayStart, durationLabel, HOUR, MIN, relDay, timeLabel, whenLabel } from "@/engine/time"
import { DEMO_START } from "@/engine/clinic"
import { Failed, Loading, money, Pill } from "@/components/ui"
import { describe } from "@/lib/describe"
import { useDemo } from "@/lib/demo"

export function DemoClient() {
  const d = useDemo()
  const [flash, setFlash] = useState("")
  if (d.failed) return <div className="wrap" style={{ paddingTop: 24 }}><Failed /></div>
  return (
    <div className="wrap" style={{ paddingTop: 28, paddingBottom: 24 }}>
      <Box gap="small" margin={{ bottom: "medium" }}>
        <Heading level={1} margin="none">Demo clock</Heading>
        <Paragraph margin="none">
          The clinic&apos;s week, starting {whenLabel(DEMO_START)}. Time only moves when you press a button, and each step fires whatever falls due on the way: reminders, waitlist offers, holds running out, deposits settling.
        </Paragraph>
      </Box>
      <Box background="sand" round="14px" pad="medium" margin={{ bottom: "medium" }} gap="xsmall">
        <Heading level={2} margin="none" size="small">Try this</Heading>
        <ol className="try">
          <li>Press <strong>+1 day</strong>, then under <strong>Front desk</strong> cancel one of today&apos;s appointments as the client. Inside 24 hours, the deposit is kept unless the time is refilled.</li>
          <li>The freed time goes straight to the first person on the waitlist who fits, with a {POLICY.holdMinutes}-minute hold. The offer text appears in the <strong>Outbox</strong>.</li>
          <li>Open the offer and take it as that client (the canceller&apos;s deposit is refunded), or press <strong>+30 min</strong> to let the hold run out and watch it move to the next person.</li>
        </ol>
      </Box>
      {!d.ready || !d.state ? <Loading /> : (
        <>
          {flash && <Box background="ok-bg" pad="small" round="small" margin={{ bottom: "small" }} role="status"><Text>{flash}</Text></Box>}
          <div className="demo-grid">
            <Box gap="medium">
              <Controls onFlash={setFlash} />
              <FrontDesk onFlash={setFlash} />
            </Box>
            <Box gap="medium">
              <ComingUp />
              <Outbox />
              <EventLog />
            </Box>
          </div>
        </>
      )}
    </div>
  )
}

function Card({ title, id, children, note }: { title: string; id?: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className="card">
      <Box direction="row" justify="between" align="baseline" wrap gap="small" margin={{ bottom: "small" }}>
        <Heading level={2} margin="none" size="small" id={id ? `${id}-h` : undefined}>{title}</Heading>
        {note}
      </Box>
      {children}
    </section>
  )
}

function Controls({ onFlash }: { onFlash: (s: string) => void }) {
  const d = useDemo()
  const s = d.state!
  const next = nextAt(s, d.now)
  const nextItem = next ? agenda(s).find((i) => i.at === next) : null
  const go = (t: number) => {
    const evs = d.moveTo(t)
    const msgs = evs.filter((e) => e.t === "message").length
    const offers = evs.filter((e) => e.t === "offer_sent").length
    onFlash(`Clock moved to ${whenLabel(t)}. ${evs.length ? `${evs.length} events fired${msgs ? `, ${msgs} messages` : ""}${offers ? `, ${offers} waitlist offers` : ""}.` : "Nothing fell due."}`)
  }
  return (
    <Card title="Move the clock" id="controls" note={<span className="label-sample">Demo clock</span>}>
      <Box margin={{ bottom: "small" }}>
        <Text size="30px" weight={700} className="tabular" style={{ fontFamily: "var(--font-head)", lineHeight: "38px" }}>{whenLabel(d.now)}</Text>
        <Text size="15px" color="text-weak">Simulated Melbourne time. Real time isn&apos;t used.</Text>
      </Box>
      <Box direction="row" gap="small" wrap>
        <Button label="+30 min" onClick={() => go(d.now + 30 * MIN)} />
        <Button label="+2 hours" onClick={() => go(d.now + 2 * HOUR)} />
        <Button label="+1 day" onClick={() => go(addLocalDays(d.now, 1))} />
        <Button primary label="Next event" onClick={() => next && go(next)} disabled={!next} />
      </Box>
      {nextItem && <Text size="15px" margin={{ top: "small" }}>Next: {whenLabel(nextItem.at)}, {nextItem.label.replace(/\.$/, "")}.</Text>}
      <Box direction="row" align="center" gap="small" margin={{ top: "medium" }} wrap>
        <Button label="Reset demo" onClick={() => { d.reset(); onFlash("Demo reset: your bookings are gone and the clock is back to the start.") }} />
        <Text size="15px" color="text-weak">{d.visitorCount ? `${d.visitorCount} events from you, saved in this browser.` : "Nothing changed yet."}</Text>
      </Box>
    </Card>
  )
}

function ComingUp() {
  const d = useDemo()
  const items = agenda(d.state!).filter((i) => i.at > d.now && i.kind !== "offer").slice(0, 6)
  return (
    <Card title="Coming up" id="coming">
      {items.length === 0 ? <Text>Nothing queued.</Text> : (
        <ul className="list-reset rows">
          {items.map((i, n) => (
            <li key={n}><Text className="tabular" weight={700} style={{ minWidth: "8.5rem", display: "inline-block" }}>{relDay(i.at, d.now)} {timeLabel(i.at)}</Text> <Text>{i.label}</Text></li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function apptTags(a: Appt) {
  return (
    <Box direction="row" gap="xsmall" wrap>
      {a.status === "confirmed" ? <Pill tone="ok">Confirmed</Pill> : <Pill tone="warn">Not confirmed</Pill>}
      {a.depositState === "held" && <Pill tone="info">{money(a.deposit)} deposit</Pill>}
      {a.source === "waitlist" && <Pill tone="ok">From waitlist</Pill>}
      {a.reminders.length > 0 && <Pill>{a.reminders.map((r) => r.slice(1) + " h").join(", ")} sent</Pill>}
    </Box>
  )
}

function FrontDesk({ onFlash }: { onFlash: (s: string) => void }) {
  const d = useDemo()
  const s = d.state!
  const [confirming, setConfirming] = useState<string | null>(null)
  const [err, setErr] = useState("")
  const upcoming = useMemo(() => [...s.appts.values()].filter((a) => isActive(a) && a.start > d.now && a.start < addLocalDays(dayStart(d.now), 3)).sort((a, b) => a.start - b.start), [s, d.version, d.now]) // eslint-disable-line react-hooks/exhaustive-deps
  const due = [...s.appts.values()].filter((a) => isActive(a) && a.start <= d.now && a.start > d.now - 3 * 24 * HOUR).sort((a, b) => a.start - b.start)
  const offers = [...s.offers.values()].filter((o) => o.state === "open")
  const entries = [...s.entries.values()].filter((e) => e.active && e.to > d.now).sort((a, b) => a.joinedAt - b.joinedAt)

  const doCancel = (a: Appt) => {
    const r = d.act((st, now) => cancel(st, a.id, "client", now))
    setConfirming(null)
    if (!r.ok) { setErr(r.error); return }
    const offer = r.events.find((e) => e.t === "offer_sent")
    onFlash(offer && offer.t === "offer_sent" ? `Cancelled. The time went straight to ${s.entries.get(offer.offer.entryId)?.client.name} on the waitlist, held until ${timeLabel(offer.offer.expiresAt)}.` : `Cancelled. ${r.events.some((e) => e.t === "slot_released") ? "Nobody on the waitlist fits that time, so it's open for online booking." : ""}`)
  }
  const outcome = (a: Appt, o: "attended" | "no_show") => {
    const r = d.act((st, now) => markOutcome(st, a.id, o, now))
    if (!r.ok) setErr(r.error)
    else onFlash(o === "attended" ? `${a.client.name} marked as arrived.` : `${a.client.name} marked as a no-show.${a.depositState === "held" ? ` The ${money(a.deposit)} deposit is kept.` : ""}`)
  }

  return (
    <Card title="Front desk" id="desk">
      {err && <Box background="coral-bg" pad="small" round="small" role="alert" margin={{ bottom: "small" }}><Text>{err}</Text></Box>}
      <Tabs justify="start">
        <Tab title={`Next 3 days (${upcoming.length})`}>
          <ul className="list-reset appts">
            {upcoming.slice(0, 30).map((a) => (
              <li key={a.id}>
                <Box direction="row" justify="between" wrap gap="small" align="start">
                  <Box gap="2px">
                    <Text weight={700} className="tabular">{relDay(a.start, d.now)} {timeLabel(a.start)} · {a.client.name}</Text>
                    <Text size="15px" color="text-weak">{service(a.serviceId).name} with {practitioner(a.practitionerId).name.split(" ")[0]} · {a.id}</Text>
                    {apptTags(a)}
                  </Box>
                  <Box direction="row" gap="xsmall" wrap>
                    <Link className="btn-link" href={`/manage/${a.id}`}>Open as client</Link>
                    <Button label="Client cancels" onClick={() => { setErr(""); setConfirming(confirming === a.id ? null : a.id) }} aria-expanded={confirming === a.id} />
                  </Box>
                </Box>
                {confirming === a.id && (
                  <Box background="coral-bg" pad="small" round="small" margin={{ top: "small" }} gap="small">
                    <Text>{cancelOutcome(a.start, d.now, a.depositState === "held" ? a.deposit : 0, "client").text}</Text>
                    <Box direction="row" gap="small" wrap><Button primary color="coral" label="Confirm cancellation" onClick={() => doCancel(a)} /><Button label="Keep it" onClick={() => setConfirming(null)} /></Box>
                  </Box>
                )}
              </li>
            ))}
            {upcoming.length === 0 && <li><Text>No upcoming appointments in the next three days.</Text></li>}
          </ul>
        </Tab>
        <Tab title={`Waitlist (${entries.length})`}>
          <Box gap="small" margin={{ top: "small" }}>
            {offers.map((o) => {
              const e = s.entries.get(o.entryId)!
              return (
                <Box key={o.id} background="amber-bg" round="small" pad="small" gap="xsmall">
                  <Text weight={700}>Held for {e.client.name}: {whenLabel(o.slot.start)} with {practitioner(o.slot.practitionerId).name.split(" ")[0]}</Text>
                  <Text size="15px">Hold ends {timeLabel(o.expiresAt)}, {durationLabel(Math.max(0, o.expiresAt - d.now))} left on the demo clock. If it runs out, the next person who fits gets the offer.</Text>
                  <Box direction="row"><Link className="btn-link primary" href={`/offer/${o.id}`}>Open the offer as {e.client.name.split(" ")[0]}</Link></Box>
                </Box>
              )
            })}
            <ol className="wl">
              {entries.map((e) => (
                <li key={e.id}>
                  <Text weight={700}>{e.client.name}</Text> <Text size="15px" color="text-weak">· {service(e.serviceId).name} · {e.practitionerId === "any" ? "anyone" : practitioner(e.practitionerId).name.split(" ")[0]} · {e.part === "any" ? "any time" : e.part + "s"} · {dayLabel(Math.max(e.from, d.now))} to {dayLabel(e.to - 1)}</Text>
                </li>
              ))}
            </ol>
            <Text size="15px" color="text-weak">In join order: offers go to the earliest person whose treatment, practitioner, dates and time of day fit.</Text>
            <JoinForm onFlash={onFlash} />
          </Box>
        </Tab>
        <Tab title={`Needs an outcome (${due.length})`}>
          <ul className="list-reset appts">
            {due.map((a) => (
              <li key={a.id}>
                <Box direction="row" justify="between" wrap gap="small" align="center">
                  <Box gap="2px">
                    <Text weight={700} className="tabular">{relDay(a.start, d.now)} {timeLabel(a.start)} · {a.client.name}</Text>
                    <Text size="15px" color="text-weak">{service(a.serviceId).name} · {a.depositState === "held" ? `${money(a.deposit)} deposit held` : "no deposit"}</Text>
                  </Box>
                  <Box direction="row" gap="xsmall"><Button primary label="Arrived" onClick={() => outcome(a, "attended")} /><Button label="No-show" onClick={() => outcome(a, "no_show")} /></Box>
                </Box>
              </li>
            ))}
            {due.length === 0 && <li><Text>Nothing to mark. Move the clock past an appointment&apos;s start time and it appears here.</Text></li>}
          </ul>
        </Tab>
      </Tabs>
    </Card>
  )
}

function JoinForm({ onFlash }: { onFlash: (s: string) => void }) {
  const d = useDemo()
  const [name, setName] = useState("")
  const [svc, setSvc] = useState("facial")
  const [part, setPart] = useState<"any" | "morning" | "afternoon">("any")
  return (
    <Box border={{ color: "border" }} round="small" pad="small" gap="small">
      <Heading level={3} margin="none" size="small">Add someone to the waitlist</Heading>
      <Box direction="row" gap="small" wrap align="end">
        <Box width={{ min: "180px" }}><label htmlFor="wl-name"><Text size="15px" weight={600}>Name</Text></label><TextInput id="wl-name" value={name} onChange={(e) => setName(e.target.value)} /></Box>
        <Box width={{ min: "200px" }}><label htmlFor="wl-svc__input" id="wl-svc-label"><Text size="15px" weight={600}>Treatment</Text></label><Select id="wl-svc" aria-labelledby="wl-svc-label" options={SERVICES.filter((x) => x.deposit).map((x) => ({ label: x.name, value: x.id }))} labelKey="label" valueKey={{ key: "value", reduce: true }} value={svc} onChange={({ value }) => setSvc(value)} /></Box>
        <Box width={{ min: "160px" }}><label htmlFor="wl-part__input" id="wl-part-label"><Text size="15px" weight={600}>Time of day</Text></label><Select id="wl-part" aria-labelledby="wl-part-label" options={[{ label: "Any time", value: "any" }, { label: "Mornings", value: "morning" }, { label: "Afternoons", value: "afternoon" }]} labelKey="label" valueKey={{ key: "value", reduce: true }} value={part} onChange={({ value }) => setPart(value)} /></Box>
        <Button label="Join for 7 days" disabled={name.trim().length < 2} onClick={() => {
          const r = d.act((s, now) => joinWaitlist(s, { client: { name: name.trim(), phone: "0491 570 156", email: "waitlist@example.com" }, serviceId: svc, practitionerId: "any", from: dayStart(now), to: addLocalDays(dayStart(now), 7), part }, now))
          if (r.ok) { onFlash(`${name.trim()} joined the waitlist.`); setName("") }
        }} />
      </Box>
    </Box>
  )
}

function Outbox() {
  const d = useDemo()
  const msgs = d.state!.messages.slice(-20).reverse()
  return (
    <Card title="Outbox" id="outbox" note={<Text size="15px" color="text-weak">Shown here, never sent</Text>}>
      <ul className="list-reset msgs" tabIndex={0} aria-label="Messages, newest first">
        {msgs.map((m) => (
          <li key={m.id}>
            <Text size="14px" color="text-weak" className="tabular">To {m.to} · SMS · {relDay(m.at, d.now)} {timeLabel(m.at)}{m.at < DEMO_START ? " · sample history" : ""}</Text>
            <div className="sms">
              {m.body}
              {m.links.length > 0 && <span className="sms-links">{m.links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}</span>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function EventLog() {
  const d = useDemo()
  const s = d.state!
  const evs = d.events.slice(-40).reverse()
  return (
    <Card title="Event log" id="log" note={<Text size="15px" color="text-weak">Newest first · the dashboard counts these</Text>}>
      <ol className="list-reset log" tabIndex={0} aria-label="Events, newest first">
        {evs.map((e, i) => (
          <li key={d.events.length - i}><span className="mono tabular">{relDay(e.at, d.now)} {timeLabel(e.at)}</span> <span className="mono ev">{e.t}</span> <Text size="15px">{describe(e, s)}</Text></li>
        ))}
      </ol>
    </Card>
  )
}
