import { DEMO_START, PRACTITIONERS, SERVICES, service } from "./clinic"
import { acceptOffer, apply, book, step, cancel, confirm, declineOffer, empty, freeSlots, joinWaitlist, markOutcome, RuleError, type State } from "./engine"
import { POLICY } from "./policy"
import { addLocalDays, dayStart, DAY, HOUR, MIN, toLocal } from "./time"
import type { Ev } from "./types"

/**
 * Sample history: four weeks of scripted bookings run through the real engine, ending at the demo clock's start.
 * Who books, cancels, confirms or misses an appointment is a seeded random draw: sample data, not a real clinic's.
 */
const FIRST = ["Mia", "Chloe", "Olivia", "Grace", "Ruby", "Zoe", "Isabella", "Harper", "Amelia", "Sienna", "Ella", "Matilda", "Priya", "Mei", "Leila", "Sofia", "Hannah", "Jade", "Lucas", "Ethan", "Kai", "Daniel", "Tom", "Sam"]
const LAST = ["B.", "C.", "D.", "F.", "H.", "K.", "L.", "M.", "N.", "P.", "R.", "S.", "T.", "W."]
/** ACMA's numbers reserved for fiction (0491 570 xxx and friends). */
const PHONES = ["0491 570 006", "0491 570 156", "0491 570 157", "0491 570 158", "0491 570 159", "0491 570 110", "0491 570 313", "0491 570 737", "0491 571 266", "0491 571 491", "0491 571 804", "0491 572 549", "0491 572 665", "0491 572 983", "0491 573 770", "0491 573 087", "0491 574 118", "0491 574 632", "0491 575 254", "0491 575 789", "0491 576 398", "0491 576 801", "0491 577 426", "0491 577 644", "0491 578 957", "0491 578 148", "0491 578 888", "0491 579 212", "0491 579 760", "0491 579 455"]

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

type Action = { at: number; run: () => Ev[] }

export interface Seed { events: Ev[]; start: number; end: number; /** Stats window: the four whole weeks before the demo starts (the first week of simulation is warm-up). */ from: number }

export function seed(end = DEMO_START, days = 35, perDay = 9): Seed {
  const r = rng(20270201)
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
  const s: State = empty()
  const log: Ev[] = []
  const start = dayStart(end - days * DAY) + 8 * HOUR
  const queue: Action[] = []
  const push = (a: Action) => { queue.push(a); queue.sort((x, y) => x.at - y.at) }
  let people = 0
  const person = () => { const i = people++; const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`; return { name, phone: PHONES[i % PHONES.length], email: `${name.split(" ")[0].toLowerCase()}${i}@example.com` } }
  const seenMsgs = new Set<string>()

  const exec = (now: number, evs: Ev[]) => { for (const e of evs) { apply(s, e); log.push(e) } react(now) }
  /** After anything happens, script how people respond to new reminders and offers. */
  const react = (now: number) => {
    for (const m of s.messages) {
      if (seenMsgs.has(m.id)) continue
      seenMsgs.add(m.id)
      if ((m.kind === "r48" || m.kind === "r24") && m.apptId && r() < 0.72) {
        const id = m.apptId
        push({ at: m.at + Math.floor(r() * 3 * HOUR) + 5 * MIN, run: () => safe(() => confirm(s, id, cur)) })
      }
      if (m.kind === "offer" && m.offerId) {
        const id = m.offerId, roll = r()
        if (roll < 0.62) push({ at: m.at + Math.floor(r() * 20 * MIN) + 2 * MIN, run: () => safe(() => acceptOffer(s, id, cur)) })
        else if (roll < 0.8) push({ at: m.at + Math.floor(r() * 15 * MIN) + 2 * MIN, run: () => safe(() => declineOffer(s, id, cur)) })
      }
    }
    void now
  }
  const safe = (f: () => Ev[]) => { try { return f() } catch (e) { if (e instanceof RuleError) return []; throw e } }
  let cur = start

  // Bookings and waitlist joins through the four weeks, each with a scripted fate.
  for (let d = 0; d < days; d++) {
    const day = addLocalDays(start, d)
    for (let k = 0; k < perDay; k++) {
      const at = day + Math.floor(r() * 12 * HOUR)
      push({ at, run: () => {
        const svc = pick(SERVICES)
        for (let tries = 0; tries < 6; tries++) {
          const target = addLocalDays(dayStart(at), 1 + Math.floor(r() * 9))
          const slots = freeSlots(s, svc.id, "any", target, at)
          if (!slots.length) continue
          const slot = slots[Math.floor(r() * slots.length)]
          const evs = safe(() => book(s, { client: person(), serviceId: svc.id, slot, acceptedPolicy: true }, at))
          if (!evs.length) continue
          const id = (evs[0] as Extract<Ev, { t: "booked" }>).appt.id
          const fate = r()
          if (fate < 0.1) push({ at: Math.max(at + HOUR, slot.start - (POLICY.freeCancelHours + 2 + r() * 72) * HOUR), run: () => safe(() => cancel(s, id, "client", cur)) })
          else if (fate < 0.15) push({ at: slot.start - (2.5 + r() * 18) * HOUR, run: () => safe(() => cancel(s, id, "client", cur)) })
          else if (fate < 0.195) push({ at: slot.start + 20 * MIN, run: () => safe(() => markOutcome(s, id, "no_show", cur)) })
          else push({ at: slot.start + service(svc.id).minutes * MIN, run: () => safe(() => markOutcome(s, id, "attended", cur)) })
          return evs
        }
        return []
      } })
    }
    for (let k = 0, joins = 1 + Math.floor(r() * 2); k < joins; k++) {
      const at = day + Math.floor(r() * 10 * HOUR)
      push({ at, run: () => {
        const from = addLocalDays(dayStart(at), Math.floor(r() * 2))
        return joinWaitlist(s, { client: person(), serviceId: pick(["facial", "facial", "led", "led", "microderm", "peel"]), practitionerId: r() < 0.75 ? "any" : pick(PRACTITIONERS).id, from, to: addLocalDays(from, 6 + Math.floor(r() * 6)), part: pick(["any", "any", "any", "morning", "afternoon"] as const) }, at)
      } })
    }
  }
  // A waitlist for the week after the demo starts, so a visitor's cancellation has someone to go to.
  for (const [i, part] of (["any", "morning", "afternoon", "any", "any", "any"] as const).entries()) {
    const at = end - (6 - i) * 3 * HOUR
    push({ at, run: () => joinWaitlist(s, { client: person(), serviceId: ["facial", "led", "microderm", "peel", "facial", "led"][i], practitionerId: "any", from: dayStart(end), to: addLocalDays(dayStart(end), 7), part }, at) })
  }

  // Event by event: whichever comes first, something the engine has due or the next scripted action.
  for (let guard = 0; guard < 200_000; guard++) {
    const ta = queue.length ? queue[0].at : Infinity
    const fired = step(s, Math.min(ta, end), log)
    if (fired.length) { cur = Math.max(cur, fired[0].at); react(cur); continue }
    if (ta > end) break
    const a = queue.shift()!
    cur = Math.max(cur, a.at)
    exec(cur, a.run())
  }
  return { events: log, start, end, from: dayStart(end - 28 * DAY) }
}

export const seedSummary = (sd: Seed) => ({ events: sd.events.length, from: toLocal(sd.start), to: toLocal(sd.end) })
