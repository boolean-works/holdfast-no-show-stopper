"use client"

import { Box, Button, Heading, Paragraph, Text } from "grommet"
import { Calendar as CalIcon } from "grommet-icons"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useMemo, useState } from "react"
import { CLINIC, practitioner, service } from "@/engine/clinic"
import { cancel, confirm, freeSlots, isActive, reschedule } from "@/engine/engine"
import { googleLink } from "@/engine/ics"
import { cancelOutcome, POLICY } from "@/engine/policy"
import { addLocalDays, dayLabel, dayStart, HOUR, timeLabel, toLocal, whenLabel } from "@/engine/time"
import { Failed, Loading, money, Pill } from "@/components/ui"
import { useDemo } from "@/lib/demo"

const STATUS: Record<string, string> = { booked: "Booked, not yet confirmed", confirmed: "Confirmed", cancelled: "Cancelled", attended: "Attended", no_show: "Missed" }

export function ManageClient() {
  const { id } = useParams<{ id: string }>()
  const d = useDemo()
  const [mode, setMode] = useState<"none" | "cancel" | "move">("none")
  const [msg, setMsg] = useState("")
  const [err, setErr] = useState("")
  const [day, setDay] = useState<number | null>(null)
  const a = d.state?.appts.get(id)
  const days = useMemo(() => {
    const out: number[] = []
    for (let i = 1; out.length < 8 && i < 21; i++) { const t = addLocalDays(dayStart(d.now), i); if (CLINIC.hours[toLocal(t).dow]) out.push(t) }
    return out
  }, [d.now])
  const slots = useMemo(() => (d.state && a && day !== null ? freeSlots(d.state, a.serviceId, "any", day, d.now).filter((s) => s.start - d.now >= POLICY.freeCancelHours * HOUR) : []), [d.state, d.version, a, day, d.now]) // eslint-disable-line react-hooks/exhaustive-deps

  if (d.failed) return <div className="wrap" style={{ paddingTop: 24 }}><Failed /></div>
  if (!d.ready) return <div className="wrap"><Loading /></div>
  if (!a) return (
    <div className="wrap" style={{ paddingTop: 28 }}>
      <Heading level={1}>Appointment not found</Heading>
      <Paragraph>This demo keeps bookings in your browser. If you reset the demo or opened the link in another browser, it won&apos;t be here. <Link className="u" href="/book">Make a booking</Link>.</Paragraph>
    </div>
  )

  const svc = service(a.serviceId)
  const upcoming = isActive(a) && a.start > d.now
  const freeUntil = a.start - POLICY.freeCancelHours * HOUR
  const out = cancelOutcome(a.start, d.now, a.depositState === "held" ? a.deposit : 0, "client")
  const origin = typeof window === "undefined" ? "" : window.location.origin
  const icsHref = `/api/ics?id=${a.id}&start=${a.start}&end=${a.end}&p=${a.practitionerId}&seq=${d.events.filter((e) => e.t === "rescheduled" && e.apptId === a.id).length}${a.status === "cancelled" ? "&cancelled=1" : ""}`

  const doIt = (fn: Parameters<typeof d.act>[0], ok: string) => {
    setErr("")
    const r = d.act(fn)
    if (!r.ok) setErr(r.error)
    else { setMsg(ok); setMode("none") }
  }

  return (
    <div className="wrap" style={{ paddingTop: 28, paddingBottom: 24 }}>
      <Box gap="medium" width={{ max: "760px" }}>
        <Box gap="xsmall">
          <Text size="15px" color="text-weak">Hi {a.client.name.split(" ")[0]}, this is your appointment at {CLINIC.name}</Text>
          <Heading level={1} margin="none">{whenLabel(a.start)}</Heading>
          <Text>{svc.name} with {practitioner(a.practitionerId).name}, {svc.minutes} minutes, {CLINIC.suburb}</Text>
          <Box direction="row" gap="xsmall" wrap margin={{ top: "xsmall" }}>
            <Pill tone={a.status === "confirmed" || a.status === "attended" ? "ok" : a.status === "booked" ? "warn" : "bad"}>{STATUS[a.status]}</Pill>
            {a.deposit > 0 && <Pill tone="info">{a.depositState === "held" ? `${money(a.deposit)} deposit paid` : a.depositState === "refunded" ? `${money(a.deposit)} deposit refunded` : a.depositState === "forfeited" ? `${money(a.deposit)} deposit kept` : a.depositState === "applied" ? "Deposit taken off the bill" : a.depositState === "pending" ? "Deposit kept unless the time is refilled" : "Deposit"}</Pill>}
          </Box>
        </Box>
        {msg && <Box background="ok-bg" pad="small" round="small" role="status"><Text>{msg}</Text></Box>}
        {err && <Box background="coral-bg" pad="small" round="small" role="alert"><Text>{err}</Text></Box>}
        {upcoming && (
          <>
            <Text>{freeUntil > d.now ? <>Free to cancel or move until <strong>{whenLabel(freeUntil)}</strong>.</> : <>You&apos;re inside the {POLICY.freeCancelHours}-hour window: cancelling now keeps the deposit unless someone on the waitlist takes the time.</>}</Text>
            <Box direction="row" gap="small" wrap>
              {a.status === "booked" && <Button primary label="Confirm I'm coming" onClick={() => doIt((s, now) => confirm(s, a.id, now), "Thanks, you're confirmed.")} />}
              {freeUntil > d.now && <Button label="Move it" aria-expanded={mode === "move"} onClick={() => { setMode(mode === "move" ? "none" : "move"); setDay(days[0] ?? null) }} />}
              <Button label="Cancel" aria-expanded={mode === "cancel"} onClick={() => setMode(mode === "cancel" ? "none" : "cancel")} />
            </Box>
          </>
        )}
        {mode === "cancel" && upcoming && (
          <Box background="coral-bg" pad="medium" round="small" gap="small">
            <Text weight={700}>Cancel {whenLabel(a.start)}?</Text>
            <Text>{out.text}</Text>
            <Box direction="row" gap="small" wrap><Button primary color="coral" label="Yes, cancel it" onClick={() => doIt((s, now) => cancel(s, a.id, "client", now), "Cancelled. A text with the deposit outcome is in the outbox.")} /><Button label="Keep my appointment" onClick={() => setMode("none")} /></Box>
          </Box>
        )}
        {mode === "move" && upcoming && (
          <Box border={{ color: "border" }} round="small" pad="medium" gap="small" background="background-front">
            <Text weight={700}>Pick a new time. Your deposit moves with it.</Text>
            <div className="chips" role="group" aria-label="Day">{days.map((t) => <button key={t} type="button" className={`chip${day === t ? " on" : ""}`} aria-pressed={day === t} onClick={() => setDay(t)}>{dayLabel(t)}</button>)}</div>
            <div className="chips" role="group" aria-label="Time">
              {slots.slice(0, 30).map((s) => <button key={`${s.practitionerId}-${s.start}`} type="button" className="chip" onClick={() => doIt((st, now) => reschedule(st, a.id, s, now), `Moved to ${whenLabel(s.start)}. The old time has gone to the waitlist.`)}>{timeLabel(s.start)} · {practitioner(s.practitionerId).name.split(" ")[0]}</button>)}
              {slots.length === 0 && <Text>No free times that day.</Text>}
            </div>
          </Box>
        )}
        <Box id="calendar" gap="small">
          <Heading level={2} margin="none" size="small">Calendar</Heading>
          <Box direction="row" gap="small" wrap>
            <a className="btn-link" href={icsHref} download={`tidewell-${a.id}.ics`}><CalIcon color="kelp" size="18px" aria-hidden />Download .ics</a>
            {a.status !== "cancelled" && <a className="btn-link" href={googleLink({ id: a.id, start: a.start, end: a.end, practitionerId: a.practitionerId, origin })} target="_blank" rel="noopener noreferrer">Google Calendar</a>}
          </Box>
          <Text size="15px" color="text-weak">The invite says &quot;Appointment at {CLINIC.name}&quot;. It never names the treatment, because calendars get shared.</Text>
        </Box>
        <Text size="15px" color="text-weak">Demo note: in production this page sits behind a signed, expiring link in the text message, not a plain id.</Text>
      </Box>
    </div>
  )
}
