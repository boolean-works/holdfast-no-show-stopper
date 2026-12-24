"use client"

import { Box, Heading, Meter, Paragraph, Text } from "grommet"
import { useMemo } from "react"
import { DEMO_START } from "@/engine/clinic"
import { stats, type Stats } from "@/engine/stats"
import { dayLabel, whenLabel } from "@/engine/time"
import { money, pct, Stat } from "@/components/ui"
import { C } from "@/components/theme"
import { useDemo } from "@/lib/demo"

export function DashboardClient({ initial }: { initial: Stats }) {
  const d = useDemo()
  const live = d.ready && d.visitorCount > 0
  const st = useMemo(() => (live ? stats(d.events, d.seedFrom, d.now) : initial), [live, d.events, d.seedFrom, d.now, d.version, initial]) // eslint-disable-line react-hooks/exhaustive-deps
  const weeks = st.weeks.filter((w) => !w.partial || w.attended + w.noShows + w.cancelled > 0).map((w) => ({ ...w, label: dayLabel(w.start).replace(/^\w+ /, "") + (w.partial ? "*" : "") }))
  return (
    <div className="wrap" style={{ paddingTop: 28, paddingBottom: 24 }}>
      <Box gap="small" margin={{ bottom: "medium" }}>
        <Heading level={1} margin="none">Dashboard</Heading>
        <Paragraph margin="none">
          {dayLabel(st.from)} to {whenLabel(st.to)}. {live ? "Includes what you did on the demo clock." : "Four weeks of sample history, before the demo clock starts."} Every number below is counted from the event log; the formulas are at the bottom.
        </Paragraph>
        <Box direction="row"><span className="label-sample">Sample history: scripted bookings, random outcomes, not real clinic data</span></Box>
      </Box>

      <div className="stat-grid">
        <Stat label="No-show rate" value={pct(st.noShowRate)} note={`${st.noShows} no-shows in ${st.noShows + st.attended} appointments that reached their time`} tone="bad">
          <Meter type="bar" values={[{ value: st.noShowRate * 100, color: C.coral }]} max={100} thickness="small" size="full" a11yTitle={`No-show rate ${pct(st.noShowRate)}`} background="background-contrast" round margin={{ top: "xsmall" }} />
        </Stat>
        <Stat label="Freed slots refilled" value={`${st.refilled} of ${st.freed}`} note={`${pct(st.refillRate)} of cancelled or moved times went to someone on the waitlist`} tone="ok">
          <Meter type="bar" values={[{ value: st.refillRate * 100, color: C.kelp }]} max={100} thickness="small" size="full" a11yTitle={`Refill rate ${pct(st.refillRate)}`} background="background-contrast" round margin={{ top: "xsmall" }} />
        </Stat>
        <Stat label="Value refilled" value={money(st.refilledValue)} note="Price of the appointments booked from waitlist offers" tone="ok" />
        <Stat label="Deposits held now" value={money(st.deposits.heldNow)} note={`On ${st.deposits.heldNowCount} upcoming bookings`} />
      </div>

      <div className="stat-grid" style={{ marginTop: "1rem" }}>
        <Stat label="Deposits kept" value={money(st.deposits.forfeited)} note={`${money(st.forfeitedFor.noShow)} from no-shows, ${money(st.forfeitedFor.lateCancel)} from late cancellations nobody took`} />
        <Stat label="Deposits refunded" value={money(st.deposits.refunded)} note="Early cancellations, and late ones the waitlist refilled" />
        <Stat label="Reminders confirmed" value={pct(st.reminders.confirmRate)} note={`${st.reminders.confirmed} of the bookings that got a 48 h or 24 h reminder; ${st.reminders.sent} reminders sent`} />
        <Stat label="Waitlist offers" value={`${st.offers.sent}`} note={`${st.offers.accepted} taken, ${st.offers.declined} passed on, ${st.offers.expired} ran out${st.offers.medianMinutesToAccept !== null ? `; median ${st.offers.medianMinutesToAccept} min to accept` : ""}`} />
      </div>

      <section className="card" style={{ marginTop: "1.25rem" }} aria-labelledby="weekly-h">
        <Heading level={2} size="small" margin={{ top: "none", bottom: "small" }} id="weekly-h">Week by week</Heading>
        <WeekBars weeks={weeks} />
        <Box direction="row" gap="medium" wrap margin={{ vertical: "small" }} aria-hidden="true">
          {[["Attended", C.kelp], ["Cancelled", "#c9b27d"], ["Refilled", C.tide], ["No-shows", C.coral]].map(([l, c]) => <Box key={l} direction="row" gap="xsmall" align="center"><span style={{ width: 14, height: 14, background: c, borderRadius: 3, display: "inline-block" }} /><Text size="15px">{l}</Text></Box>)}
        </Box>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Appointments by week">
          <table className="tbl">
            <caption className="sr-only">Appointments by week</caption>
            <thead><tr><th scope="col">Week of</th><th scope="col">Attended</th><th scope="col">No-shows</th><th scope="col">Cancelled</th><th scope="col">Refilled</th></tr></thead>
            <tbody>{weeks.map((w) => <tr key={w.start}><th scope="row">{w.label}</th><td>{w.attended}</td><td>{w.noShows}</td><td>{w.cancelled}</td><td>{w.refilled}</td></tr>)}</tbody>
          </table>
        </div>
        {weeks.some((w) => w.partial) && <Text size="15px" color="text-weak">* Week in progress.</Text>}
      </section>

      <section className="card" style={{ marginTop: "1.25rem" }} aria-labelledby="lost-h">
        <Heading level={2} size="small" margin={{ top: "none", bottom: "xsmall" }} id="lost-h">Still lost to empty chairs</Heading>
        <Text><strong>{money(st.lostValue)}</strong> of appointments: no-shows, plus freed times that nobody on the waitlist took.</Text>
      </section>

      <section className="card prose-a" style={{ marginTop: "1.25rem" }} aria-labelledby="how-h">
        <Heading level={2} size="small" margin={{ top: "none", bottom: "small" }} id="how-h">How each number is measured</Heading>
        <ul className="rules">
          <li><strong>No-show rate</strong> = no_show events ÷ (attended + no_show events) in the window. Cancellations aren&apos;t no-shows.</li>
          <li><strong>Freed slots</strong> = times that were offered to the waitlist or released after a cancellation or move made early enough to offer (at least 2 hours ahead). <strong>Refilled</strong> = offer_accepted events.</li>
          <li><strong>Value refilled</strong> = the listed price of each appointment booked from an accepted offer.</li>
          <li><strong>Deposits held now</strong> = deposits paid on bookings that haven&apos;t happened yet, as at the end of the window.</li>
          <li><strong>Deposits kept / refunded</strong> = the sum of deposit_forfeited / deposit_refunded events.</li>
          <li><strong>Reminders confirmed</strong> = bookings that confirmed after a 48 h or 24 h reminder ÷ bookings that got one.</li>
          <li>The sample history is {Math.round((DEMO_START - st.from) / 86_400_000)} days of scripted bookings run through the same engine as the demo. Who books, cancels, confirms or misses an appointment is a seeded random draw, so these numbers show what the dashboard measures, not results from a real clinic.</li>
        </ul>
      </section>
    </div>
  )
}

const SERIES = [
  { key: "attended", color: C.kelp },
  { key: "cancelled", color: "#c9b27d" },
  { key: "refilled", color: C.tide },
  { key: "noShows", color: C.coral },
] as const

/** Grouped bars per week. Decorative: the table under it carries the same numbers for screen readers. */
function WeekBars({ weeks }: { weeks: { start: number; label: string; attended: number; cancelled: number; refilled: number; noShows: number }[] }) {
  const W = 640, H = 200, pad = { l: 34, r: 8, t: 10, b: 28 }
  const max = Math.max(10, ...weeks.flatMap((w) => SERIES.map((x) => w[x.key])))
  const step = Math.ceil(max / 4 / 5) * 5
  const top = step * 4
  const gw = (W - pad.l - pad.r) / Math.max(1, weeks.length)
  const bw = Math.min(26, (gw - 24) / SERIES.length)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / top)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="presentation" aria-hidden="true" style={{ maxHeight: 260, display: "block" }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <line x1={pad.l} x2={W - pad.r} y1={y(i * step)} y2={y(i * step)} stroke="#d6e0d8" />
          <text x={pad.l - 6} y={y(i * step) + 4} textAnchor="end" fontSize="11" fill={C.ink2}>{i * step}</text>
        </g>
      ))}
      {weeks.map((w, i) => {
        const x0 = pad.l + i * gw + (gw - bw * SERIES.length) / 2
        return (
          <g key={w.start}>
            {SERIES.map((sr, j) => <rect key={sr.key} x={x0 + j * bw} y={y(w[sr.key])} width={bw - 3} height={Math.max(0, y(0) - y(w[sr.key]))} rx="2" fill={sr.color} />)}
            <text x={pad.l + i * gw + gw / 2} y={H - 8} textAnchor="middle" fontSize="12" fill={C.ink}>{w.label}</text>
          </g>
        )
      })}
    </svg>
  )
}
