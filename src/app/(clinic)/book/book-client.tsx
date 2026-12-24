"use client"

import { Box, Button, CheckBox, FormField, Heading, Paragraph, RadioButtonGroup, Text, TextInput } from "grommet"
import { Calendar as CalIcon, Checkmark } from "grommet-icons"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { CLINIC, PRACTITIONERS, SERVICES, practitioner, service } from "@/engine/clinic"
import { book, freeSlots } from "@/engine/engine"
import { googleLink } from "@/engine/ics"
import { POLICY, POLICY_POINTS } from "@/engine/policy"
import { addLocalDays, dayLabel, dayStart, timeLabel, toLocal, whenLabel, HOUR } from "@/engine/time"
import type { Slot } from "@/engine/types"
import { Failed, Loading, money } from "@/components/ui"
import { useDemo } from "@/lib/demo"

const STEPS = ["Treatment", "Time", "Your details", "Policy and deposit"]
const PENDING = "holdfast-pending-checkout"
const newRef = () => `hf-${crypto.randomUUID().slice(0, 18)}`
type Pending = { ref: string; client: { name: string; phone: string; email: string }; serviceId: string; slot: Slot }

export function BookClient() {
  const d = useDemo()
  const [step, setStep] = useState(0)
  const [svcId, setSvcId] = useState("")
  const [who, setWho] = useState("any")
  const [day, setDay] = useState<number | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("0491 570 156")
  const [email, setEmail] = useState("")
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState<string | null>(null)
  const [stripe, setStripe] = useState(false)

  useEffect(() => { fetch("/api/health").then((r) => r.json()).then((h) => setStripe(!!h.stripe)).catch(() => {}) }, [])

  // Back from Stripe Checkout: check the session server-side, then make the booking with the deposit marked as paid by Stripe.
  useEffect(() => {
    if (!d.ready) return
    const q = new URLSearchParams(window.location.search)
    const paid = q.get("paid")
    if (!paid) return
    const pending = JSON.parse(sessionStorage.getItem(PENDING) ?? "null") as Pending | null
    window.history.replaceState(null, "", "/book")
    if (!pending) return
    fetch(`/api/deposit/session?id=${encodeURIComponent(paid)}`).then((r) => r.json()).then((s) => {
      if (!s.paid || s.ref !== pending.ref) { setError("The payment didn't go through, so nothing was booked."); return }
      sessionStorage.removeItem(PENDING)
      const r = d.act((st, now) => book(st, { client: pending.client, serviceId: pending.serviceId, slot: pending.slot, acceptedPolicy: true, via: "stripe" }, now))
      if (!r.ok) { setError(`Paid, but ${r.error.toLowerCase()} The clinic would refund the deposit.`); return }
      const ev = r.events.find((e) => e.t === "booked")
      if (ev && ev.t === "booked") setDone(ev.appt.id)
    }).catch(() => setError("Couldn't check the payment with Stripe."))
  }, [d.ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const svc = svcId ? service(svcId) : null
  const days = useMemo(() => {
    const out: number[] = []
    for (let i = 0; out.length < 10 && i < 21; i++) {
      const t = addLocalDays(dayStart(d.now), i)
      if (CLINIC.hours[toLocal(t).dow]) out.push(t)
    }
    return out
  }, [d.now])
  const slots = useMemo(() => (d.state && svcId && day !== null ? freeSlots(d.state, svcId, who, day, d.now) : []), [d.state, d.version, svcId, who, day, d.now]) // eslint-disable-line react-hooks/exhaustive-deps

  if (d.failed) return <div className="wrap" style={{ paddingTop: 24 }}><Failed /></div>

  if (done && d.state) {
    const a = d.state.appts.get(done)!
    const origin = typeof window === "undefined" ? "" : window.location.origin
    const icsHref = `/api/ics?id=${a.id}&start=${a.start}&end=${a.end}&p=${a.practitionerId}`
    return (
      <div className="wrap" style={{ paddingTop: 28, paddingBottom: 24 }}>
        <Box gap="medium" width={{ max: "720px" }}>
          <Box direction="row" gap="small" align="center"><Checkmark color="kelp" aria-hidden /><Heading level={1} margin="none">You&apos;re booked</Heading></Box>
          <Box background="background-front" round="14px" border={{ color: "border" }} pad="medium" gap="xsmall">
            <Text size="22px" weight={700}>{whenLabel(a.start)}</Text>
            <Text>{service(a.serviceId).name} with {practitioner(a.practitionerId).name}, {service(a.serviceId).minutes} minutes</Text>
            <Text>{a.deposit ? `${money(a.deposit)} deposit paid (sandbox). ${money(service(a.serviceId).price - a.deposit)} to pay on the day.` : `No deposit. ${money(service(a.serviceId).price)} to pay on the day.`}</Text>
            <Text size="15px" color="text-weak">Free changes until {whenLabel(a.start - POLICY.freeCancelHours * HOUR)}.</Text>
          </Box>
          <Box direction="row" gap="small" wrap>
            <a className="btn-link primary" href={icsHref} download={`tidewell-${a.id}.ics`}><CalIcon color="white" size="18px" aria-hidden />Add to calendar (.ics)</a>
            <a className="btn-link" href={googleLink({ id: a.id, start: a.start, end: a.end, practitionerId: a.practitionerId, origin })} target="_blank" rel="noopener noreferrer">Google Calendar</a>
            <Link className="btn-link" href={`/manage/${a.id}`}>Manage this booking</Link>
          </Box>
          <Paragraph margin="none">
            The confirmation text is in the <Link className="u" href="/demo#outbox">demo outbox</Link>. Move the demo clock forward to watch the 48-hour, 24-hour and 2-hour reminders arrive. None of them names the treatment.
          </Paragraph>
          <Box><Button label="Book another" onClick={() => { setDone(null); setStep(0); setSlot(null); setAgree(false) }} alignSelf="start" /></Box>
        </Box>
      </div>
    )
  }

  const submit = async () => {
    setError("")
    if (!slot || !svc) return
    if (stripe && svc.deposit) {
      const pending: Pending = { ref: newRef(), client: { name: name.trim(), phone: phone.trim(), email: email.trim() || "client@example.com" }, serviceId: svc.id, slot }
      sessionStorage.setItem(PENDING, JSON.stringify(pending))
      const r = await fetch("/api/deposit/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ serviceId: svc.id, ref: pending.ref }) }).then((x) => x.json()).catch(() => null)
      if (r?.url) { window.location.assign(r.url); return }
      setError(r?.error ?? "Couldn't reach Stripe.")
      return
    }
    const r = d.act((s, now) => book(s, { client: { name: name.trim(), phone: phone.trim(), email: email.trim() || "client@example.com" }, serviceId: svc.id, slot, acceptedPolicy: agree }, now))
    if (!r.ok) { setError(r.error); return }
    const ev = r.events.find((e) => e.t === "booked")
    if (ev && ev.t === "booked") setDone(ev.appt.id)
  }

  const detailsOk = name.trim().length >= 2 && /^(\+?61|0)4\d{2} ?\d{3} ?\d{3}$/.test(phone.replace(/\s+/g, " ").trim()) && (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))

  return (
    <div className="wrap" style={{ paddingTop: 28, paddingBottom: 24 }}>
      <Box gap="small" margin={{ bottom: "medium" }}>
        <Heading level={1} margin="none">Book at Tidewell Skin Clinic</Heading>
        <Paragraph margin="none">Prices are in Australian dollars and include GST. The deposit is part of the price, and you see the refund rules before you pay.</Paragraph>
      </Box>
      <ol className="list-reset steps" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={i === step ? "on" : i < step ? "past" : ""}>
            <span className="n">{i + 1}</span> {s}
          </li>
        ))}
      </ol>

      {!d.ready ? <Loading /> : (
        <Box gap="medium" width={{ max: "820px" }} margin={{ top: "medium" }}>
          {step === 0 && (
            <fieldset className="fs">
              <legend><Heading level={2} margin="none">Choose a treatment</Heading></legend>
              <RadioButtonGroup
                name="treatment"
                value={svcId}
                onChange={(e) => { setSvcId(e.target.value); setSlot(null); setWho("any") }}
                options={SERVICES.map((s) => ({
                  value: s.id,
                  id: `svc-${s.id}`,
                  label: (
                    <Box pad={{ vertical: "xsmall" }}>
                      <Text weight={700}>{s.name} · {s.minutes} min · {money(s.price)}</Text>
                      <Text size="15px" color="text-weak">{s.blurb} {s.deposit ? `${money(s.deposit)} deposit.` : "No deposit."}</Text>
                    </Box>
                  ),
                }))}
                gap="small"
              />
              <Box direction="row" margin={{ top: "medium" }}><Button primary label="Next: pick a time" disabled={!svcId} onClick={() => { setStep(1); setDay(days[0] ?? null) }} /></Box>
            </fieldset>
          )}

          {step === 1 && svc && (
            <Box gap="medium">
              <fieldset className="fs">
                <legend><Heading level={2} margin="none">Who with</Heading></legend>
                <RadioButtonGroup name="who" direction="row" wrap value={who} onChange={(e) => { setWho(e.target.value); setSlot(null) }}
                  options={[{ value: "any", label: "Whoever is free", id: "who-any" }, ...PRACTITIONERS.filter((p) => p.services.includes(svc.id)).map((p) => ({ value: p.id, label: p.name, id: `who-${p.id}` }))]} gap="medium" />
              </fieldset>
              <fieldset className="fs">
                <legend><Heading level={2} margin="none">Day</Heading></legend>
                <div className="chips" role="group" aria-label="Day">
                  {days.map((t) => (
                    <button key={t} type="button" className={`chip${day === t ? " on" : ""}`} aria-pressed={day === t} onClick={() => { setDay(t); setSlot(null) }}>{dayLabel(t)}</button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="fs">
                <legend><Heading level={2} margin="none">Time</Heading></legend>
                {slots.length === 0 ? <Text>No free times that day for this treatment. Try another day or practitioner.</Text> : (
                  <div className="chips" role="group" aria-label="Time">
                    {slots.slice(0, 40).map((s) => {
                      const on = slot?.start === s.start && slot.practitionerId === s.practitionerId
                      return (
                        <button key={`${s.practitionerId}-${s.start}`} type="button" className={`chip${on ? " on" : ""}`} aria-pressed={on} onClick={() => setSlot(s)}>
                          {timeLabel(s.start)}{who === "any" ? ` · ${practitioner(s.practitionerId).name.split(" ")[0]}` : ""}
                        </button>
                      )
                    })}
                  </div>
                )}
              </fieldset>
              <Box direction="row" gap="small"><Button label="Back" onClick={() => setStep(0)} /><Button primary label="Next: your details" disabled={!slot} onClick={() => setStep(2)} /></Box>
            </Box>
          )}

          {step === 2 && (
            <Box gap="small">
              <Heading level={2} margin="none">Your details</Heading>
              <Paragraph margin="none" size="small">This demo never sends anything: the confirmation and reminders appear in the on-screen outbox. The mobile number is filled with one the Australian regulator reserves for fiction.</Paragraph>
              <FormField label="Name" htmlFor="f-name"><TextInput id="f-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></FormField>
              <FormField label="Mobile" htmlFor="f-phone" help="Australian mobile, 04xx xxx xxx"><TextInput id="f-phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" /></FormField>
              <FormField label="Email (optional)" htmlFor="f-email"><TextInput id="f-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></FormField>
              <Box direction="row" gap="small"><Button label="Back" onClick={() => setStep(1)} /><Button primary label="Next: policy and deposit" disabled={!detailsOk} onClick={() => setStep(3)} /></Box>
            </Box>
          )}

          {step === 3 && svc && slot && (
            <Box gap="medium">
              <Heading level={2} margin="none">Before you pay</Heading>
              <Box background="background-front" round="14px" border={{ color: "border" }} pad="medium" gap="xsmall">
                <Text weight={700}>{svc.name}, {whenLabel(slot.start)} with {practitioner(slot.practitionerId).name}</Text>
                <Text>Total {money(svc.price)} including GST. {svc.deposit ? <>Deposit today <strong>{money(svc.deposit)}</strong>, then {money(svc.price - svc.deposit)} on the day.</> : "No deposit for this one: you pay on the day."}</Text>
              </Box>
              <Box background="sand" round="14px" pad="medium" gap="xsmall">
                <Heading level={3} margin="none">Deposit and refund rules</Heading>
                <ul className="rules">{POLICY_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
                <Text size="15px">For this booking: free changes until <strong>{whenLabel(slot.start - POLICY.freeCancelHours * HOUR)}</strong>. <Link className="u" href="/policy">Read the full policy</Link>.</Text>
              </Box>
              <CheckBox id="agree" checked={agree} onChange={(e) => setAgree(e.target.checked)} label={`I've read and accept the cancellation policy (version ${POLICY.version}).`} />
              {error && <Box background="coral-bg" pad="small" round="small" role="alert"><Text>{error}</Text></Box>}
              <Box direction="row" gap="small" wrap>
                <Button label="Back" onClick={() => setStep(2)} />
                <Button primary disabled={!agree} onClick={submit} label={svc.deposit ? (stripe ? `Pay ${money(svc.deposit)} deposit with Stripe` : `Pay ${money(svc.deposit)} deposit (sandbox) and book`) : "Book"} />
              </Box>
              <Text size="15px" color="text-weak">
                {stripe ? "Stripe is connected on this deployment: you'll pay the deposit on Stripe's page and come back here." : "Sandbox: no card is asked for and nothing is charged. With Stripe keys set, this button opens Stripe Checkout in Australian dollars."}
              </Text>
            </Box>
          )}
        </Box>
      )}
    </div>
  )
}
