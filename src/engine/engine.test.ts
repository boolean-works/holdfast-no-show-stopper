import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { DEMO_START, SERVICES } from "./clinic"
import { acceptOffer, advance, book, cancel, confirm, declineOffer, empty, fold, freeSlots, joinWaitlist, markOutcome, reschedule, RuleError, run, type State } from "./engine"
import { POLICY } from "./policy"
import { fromLocal, HOUR, MIN, toLocal } from "./time"
import type { Ev } from "./types"

const client = (n: number) => ({ name: `Test Client ${n}`, phone: `0491 570 ${String(100 + n)}`, email: `t${n}@example.com` })
// Wednesday 3 February 2027, 10:00am, with Isla (works Wed–Sat).
const WED10 = fromLocal(2027, 2, 3, 10, 0)
const slot = (start = WED10, who = "isla") => ({ practitionerId: who, start, end: start })

function world() {
  const s: State = empty()
  const log: Ev[] = []
  return { s, log, do: (evs: Ev[], now: number) => run(s, log, evs, now) }
}

describe("booking", () => {
  it("needs the policy accepted, and takes the deposit", () => {
    const w = world()
    assert.throws(() => book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: false }, DEMO_START), RuleError)
    const evs = w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    assert.equal(evs[0].t, "booked")
    assert.ok(evs.some((e) => e.t === "deposit_paid" && e.amount === 40))
    const a = w.s.appts.get("a1")!
    assert.equal(a.end - a.start, 60 * MIN)
    assert.equal(a.depositState, "held")
  })
  it("refuses a double booking, closed hours, and a practitioner who doesn't do the treatment", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    assert.throws(() => book(w.s, { client: client(2), serviceId: "led", slot: slot(WED10 + 30 * MIN), acceptedPolicy: true }, DEMO_START), /just taken/)
    assert.throws(() => book(w.s, { client: client(2), serviceId: "led", slot: slot(fromLocal(2027, 2, 3, 18, 0)), acceptedPolicy: true }, DEMO_START), /opening hours/)
    assert.throws(() => book(w.s, { client: client(2), serviceId: "peel", slot: slot(fromLocal(2027, 2, 3, 12, 0)), acceptedPolicy: true }, DEMO_START), /doesn't do/)
    assert.throws(() => book(w.s, { client: client(2), serviceId: "led", slot: slot(fromLocal(2027, 2, 1, 10, 0), "ava"), acceptedPolicy: true }, DEMO_START), /opening hours/)
  })
  it("offers free slots on a 15-minute grid, inside hours, at least an hour ahead, and not on top of bookings", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    const free = freeSlots(w.s, "led", "isla", WED10, DEMO_START)
    assert.ok(free.length > 0)
    for (const f of free) {
      const l = toLocal(f.start)
      assert.equal(l.min % 15, 0)
      assert.ok(l.h >= 9 && toLocal(f.end).h * 60 + toLocal(f.end).min <= 18 * 60)
      assert.ok(f.end <= WED10 || f.start >= WED10 + HOUR, "overlaps the booking")
    }
    // Thursday is the late night: 10am to 8pm.
    const thu = freeSlots(empty(), "led", "isla", fromLocal(2027, 2, 4, 12), DEMO_START)
    assert.equal(toLocal(thu[0].start).h, 10)
    assert.equal(toLocal(thu.at(-1)!.end).h, 20)
  })
})

describe("reminder ladder", () => {
  it("sends 48 h, 24 h and 2 h reminders once each, at the right times", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    const fired = advance(w.s, WED10, w.log).filter((e) => e.t === "reminder_sent")
    assert.deepEqual(fired.map((e) => (e as Extract<Ev, { t: "reminder_sent" }>).rung), ["r48", "r24", "r2"])
    assert.deepEqual(fired.map((e) => (WED10 - e.at) / HOUR), [48, 24, 2])
    assert.equal(advance(w.s, WED10 + HOUR, w.log).filter((e) => e.t === "reminder_sent").length, 0)
  })
  it("skips rungs that had already passed when the booking was made", () => {
    const w = world()
    const now = WED10 - 20 * HOUR
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, now), now)
    const rungs = advance(w.s, WED10, w.log).filter((e) => e.t === "reminder_sent").map((e) => (e as Extract<Ev, { t: "reminder_sent" }>).rung)
    assert.deepEqual(rungs, ["r2"])
  })
  it("confirming changes the 24 h message to a plain see-you", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    w.do(confirm(w.s, "a1", DEMO_START + HOUR), DEMO_START + HOUR)
    const msgs = advance(w.s, WED10 - 24 * HOUR, w.log).filter((e) => e.t === "message").map((e) => (e as Extract<Ev, { t: "message" }>).msg)
    assert.match(msgs.at(-1)!.body, /see you tomorrow at 10:00am/)
  })
})

describe("cancellations and deposits", () => {
  it("refunds in full more than 24 hours ahead", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    const evs = w.do(cancel(w.s, "a1", "client", WED10 - 30 * HOUR), WED10 - 30 * HOUR)
    assert.ok(evs.some((e) => e.t === "deposit_refunded" && e.reason === "early_cancel" && e.amount === 40))
  })
  it("keeps the deposit for a late cancellation that nobody takes, settled when the slot starts", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    const t = WED10 - 5 * HOUR
    const evs = w.do(cancel(w.s, "a1", "client", t), t)
    assert.ok(!evs.some((e) => e.t.startsWith("deposit_")))
    assert.equal(w.s.appts.get("a1")!.depositState, "pending")
    assert.ok(evs.some((e) => e.t === "slot_released" && e.reason === "no_match"))
    const later = advance(w.s, WED10, w.log)
    assert.ok(later.some((e) => e.t === "deposit_forfeited" && e.reason === "late_cancel" && e.at === WED10))
  })
  it("refunds a late cancellation when the waitlist refills the slot", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    w.do(joinWaitlist(w.s, { client: client(2), serviceId: "facial", practitionerId: "any", from: WED10 - 30 * HOUR, to: WED10 + 30 * HOUR, part: "any" }, DEMO_START), DEMO_START)
    const t = WED10 - 5 * HOUR
    const evs = w.do(cancel(w.s, "a1", "client", t), t)
    const offer = evs.find((e) => e.t === "offer_sent") as Extract<Ev, { t: "offer_sent" }>
    assert.ok(offer)
    const acc = w.do(acceptOffer(w.s, offer.offer.id, t + 5 * MIN), t + 5 * MIN)
    assert.ok(acc.some((e) => e.t === "deposit_refunded" && e.apptId === "a1" && e.reason === "refilled"))
    assert.equal(w.s.appts.get("a2")!.source, "waitlist")
    assert.ok(!advance(w.s, WED10, w.log).some((e) => e.t === "deposit_forfeited"))
  })
  it("no-show keeps the deposit, attendance applies it to the bill", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    w.do(book(w.s, { client: client(2), serviceId: "led", slot: slot(WED10 + 2 * HOUR), acceptedPolicy: true }, DEMO_START), DEMO_START)
    assert.throws(() => markOutcome(w.s, "a1", "no_show", WED10 - MIN), /once the appointment time/)
    assert.ok(w.do(markOutcome(w.s, "a1", "no_show", WED10 + 20 * MIN), WED10 + 20 * MIN).some((e) => e.t === "deposit_forfeited" && e.reason === "no_show"))
    assert.ok(w.do(markOutcome(w.s, "a2", "attended", WED10 + 3 * HOUR), WED10 + 3 * HOUR).some((e) => e.t === "deposit_applied" && e.amount === 20))
  })
  it("won't move an appointment online inside the 24-hour window, and moving frees the old slot", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    assert.throws(() => reschedule(w.s, "a1", slot(WED10 + 3 * HOUR), WED10 - 10 * HOUR), /24 hours/)
    w.do(reschedule(w.s, "a1", slot(WED10 + 3 * HOUR), DEMO_START + HOUR), DEMO_START + HOUR)
    assert.equal(w.s.appts.get("a1")!.start, WED10 + 3 * HOUR)
    assert.ok(freeSlots(w.s, "facial", "isla", WED10, DEMO_START + HOUR).some((f) => f.start === WED10))
  })
})

describe("waitlist", () => {
  function setup() {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    const win = { from: WED10 - 48 * HOUR, to: WED10 + 48 * HOUR }
    w.do(joinWaitlist(w.s, { client: client(2), serviceId: "facial", practitionerId: "any", ...win, part: "afternoon" }, DEMO_START + 1 * MIN), DEMO_START + 1 * MIN)
    w.do(joinWaitlist(w.s, { client: client(3), serviceId: "led", practitionerId: "isla", ...win, part: "any" }, DEMO_START + 2 * MIN), DEMO_START + 2 * MIN)
    w.do(joinWaitlist(w.s, { client: client(4), serviceId: "facial", practitionerId: "any", ...win, part: "morning" }, DEMO_START + 3 * MIN), DEMO_START + 3 * MIN)
    return w
  }
  it("offers in join order to the first entry that fits, with a timed hold", () => {
    const w = setup()
    const t = WED10 - 20 * HOUR
    const evs = w.do(cancel(w.s, "a1", "client", t), t)
    const o = (evs.find((e) => e.t === "offer_sent") as Extract<Ev, { t: "offer_sent" }>).offer
    assert.equal(o.entryId, "w2", "afternoon-only w1 is skipped for a 10am slot")
    assert.equal(o.expiresAt - t, POLICY.holdMinutes * MIN)
    assert.equal(o.slot.end - o.slot.start, 30 * MIN, "the hold is sized to the treatment the client asked for")
    // While it's held, nobody else can book that time.
    assert.throws(() => book(w.s, { client: client(9), serviceId: "led", slot: slot(), acceptedPolicy: true }, t + MIN), /just taken/)
  })
  it("moves to the next person when a hold expires or is declined, then releases the slot", () => {
    const w = setup()
    const t = WED10 - 20 * HOUR
    w.do(cancel(w.s, "a1", "client", t), t)
    const after = advance(w.s, t + 31 * MIN, w.log)
    assert.ok(after.some((e) => e.t === "offer_expired"))
    const o2 = after.find((e) => e.t === "offer_sent") as Extract<Ev, { t: "offer_sent" }>
    assert.equal(o2.offer.entryId, "w3")
    assert.equal(o2.at, t + 30 * MIN)
    const dec = w.do(declineOffer(w.s, o2.offer.id, t + 35 * MIN), t + 35 * MIN)
    assert.ok(dec.some((e) => e.t === "slot_released" && e.reason === "no_takers"))
    assert.throws(() => acceptOffer(w.s, o2.offer.id, t + 36 * MIN), RuleError)
  })
  it("the first to accept gets it; a late accept is refused", () => {
    const w = setup()
    const t = WED10 - 20 * HOUR
    const evs = w.do(cancel(w.s, "a1", "client", t), t)
    const o = (evs.find((e) => e.t === "offer_sent") as Extract<Ev, { t: "offer_sent" }>).offer
    assert.throws(() => acceptOffer(w.s, o.id, o.expiresAt + MIN), /ended/)
    const w2 = setup()
    const evs2 = w2.do(cancel(w2.s, "a1", "client", t), t)
    const o2 = (evs2.find((e) => e.t === "offer_sent") as Extract<Ev, { t: "offer_sent" }>).offer
    const acc = w2.do(acceptOffer(w2.s, o2.id, t + 10 * MIN), t + 10 * MIN)
    assert.ok(acc.some((e) => e.t === "booked" && e.appt.client.name === "Test Client 3"))
    assert.ok(!w2.s.entries.get("w2")!.active)
    assert.throws(() => acceptOffer(w2.s, o2.id, t + 11 * MIN), /already/)
  })
  it("doesn't offer a slot less than two hours away, and a hold always ends at least 90 minutes before the start", () => {
    const w = setup()
    const late = w.do(cancel(w.s, "a1", "client", WED10 - 90 * MIN), WED10 - 90 * MIN)
    assert.ok(late.some((e) => e.t === "slot_released" && e.reason === "too_late"))
    const w2 = setup()
    const t = WED10 - 2 * HOUR
    const evs = w2.do(cancel(w2.s, "a1", "client", t), t)
    const o = (evs.find((e) => e.t === "offer_sent") as Extract<Ev, { t: "offer_sent" }>).offer
    assert.equal(o.expiresAt - t, 30 * MIN)
    assert.ok(WED10 - o.expiresAt >= 90 * MIN)
    // When that hold runs out there is no time for another, so the slot is released rather than offered again.
    assert.ok(advance(w2.s, o.expiresAt, w2.log).some((e) => e.t === "slot_released" && e.reason === "no_takers"))
  })
})

describe("privacy", () => {
  it("no message ever names a treatment", () => {
    const w = world()
    const t = DEMO_START
    for (const [i, svc] of SERVICES.entries()) {
      const at = fromLocal(2027, 2, 4, 10 + i, 0)
      w.do(book(w.s, { client: client(i), serviceId: svc.id, slot: slot(at, svc.id === "peel" || svc.id === "consult" ? "ava" : "isla"), acceptedPolicy: true }, t), t)
    }
    w.do(joinWaitlist(w.s, { client: client(8), serviceId: "peel", practitionerId: "any", from: t, to: t + 96 * HOUR, part: "any" }, t), t)
    w.do(cancel(w.s, "a5", "client", fromLocal(2027, 2, 4, 1, 0)), fromLocal(2027, 2, 4, 1, 0))
    advance(w.s, fromLocal(2027, 2, 5, 0, 0), w.log)
    const bodies = w.s.messages.map((m) => m.body.toLowerCase()).join("\n")
    assert.ok(w.s.messages.length > 10)
    for (const word of ["facial", "peel", "led", "light", "microderm", "microdermabrasion", "consultation", "consult", "acne", "laser", "treatment"]) assert.ok(!new RegExp(`\\b${word}\\b`).test(bodies), `message mentions "${word}"`)
  })
})

describe("event log", () => {
  it("state is a pure fold: replaying the log gives the same state", () => {
    const w = world()
    w.do(book(w.s, { client: client(1), serviceId: "facial", slot: slot(), acceptedPolicy: true }, DEMO_START), DEMO_START)
    w.do(joinWaitlist(w.s, { client: client(2), serviceId: "led", practitionerId: "any", from: DEMO_START, to: WED10 + HOUR, part: "any" }, DEMO_START), DEMO_START)
    w.do(cancel(w.s, "a1", "client", WED10 - 6 * HOUR), WED10 - 6 * HOUR)
    advance(w.s, WED10, w.log)
    const replay = fold(w.log)
    assert.deepEqual([...replay.appts.values()], [...w.s.appts.values()])
    assert.deepEqual([...replay.offers.values()], [...w.s.offers.values()])
    assert.equal(replay.messages.length, w.s.messages.length)
    for (let i = 1; i < w.log.length; i++) assert.ok(w.log[i].at >= w.log[i - 1].at, "log is in time order")
  })
})
