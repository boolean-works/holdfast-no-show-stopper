import { CLINIC, PRACTITIONERS, practitioner, service } from "./clinic"
import { cancelOutcome, POLICY } from "./policy"
import { DAY, dayStart, durationLabel, fromLocal, HOUR, MIN, relDay, timeLabel, toLocal, whenLabel } from "./time"
import type { Client, Ev, Message, Offer, Slot, WaitEntry } from "./types"

/**
 * Holdfast's engine: everything is an event in one append-only log. State is a fold over the log,
 * commands check the state and return new events, and `advance` fires whatever falls due as the clock moves:
 * reminders, waitlist offers and their holds, late-cancel deposits.
 */

export type Status = "booked" | "confirmed" | "cancelled" | "attended" | "no_show"
export interface Appt {
  id: string; client: Client; serviceId: string; practitionerId: string; start: number; end: number
  deposit: number; depositState: "none" | "unpaid" | "held" | "pending" | "refunded" | "forfeited" | "applied"
  status: Status; source: "online" | "waitlist"; createdAt: number; since: number; reminders: string[]; late?: boolean; cancelledAt?: number; cancelledBy?: "client" | "clinic"
  refilledBy?: string
}
export interface OfferState extends Offer { state: "open" | "accepted" | "declined" | "expired"; sentAt: number; endedAt?: number }
export interface State {
  appts: Map<string, Appt>
  entries: Map<string, WaitEntry & { active: boolean; joinedAt: number }>
  offers: Map<string, OfferState>
  /** Freed slots still being offered: appt id → queue position info. */
  freed: Map<string, { slot: Slot; serviceIds: string[]; tried: string[]; done: boolean }>
  messages: (Message & { at: number })[]
  n: { a: number; w: number; o: number; m: number }
}

export const empty = (): State => ({ appts: new Map(), entries: new Map(), offers: new Map(), freed: new Map(), messages: [], n: { a: 0, w: 0, o: 0, m: 0 } })

export function apply(s: State, e: Ev): State {
  switch (e.t) {
    case "booked": {
      const a = e.appt
      s.appts.set(a.id, { ...a, depositState: a.deposit ? "unpaid" : "none", status: "booked", createdAt: e.at, since: e.at, reminders: [] })
      s.n.a = Math.max(s.n.a, +a.id.slice(1))
      break
    }
    case "deposit_paid": upd(s, e.apptId, { depositState: "held" }); break
    case "reminder_sent": { const a = s.appts.get(e.apptId); if (a) a.reminders.push(e.rung); break }
    case "confirmed": upd(s, e.apptId, { status: "confirmed" }); break
    case "rescheduled": upd(s, e.apptId, { start: e.start, end: e.end, practitionerId: e.practitionerId, status: "booked", since: e.at, reminders: [] }); break
    case "cancelled": {
      const a = s.appts.get(e.apptId)
      if (a) Object.assign(a, { status: "cancelled", late: e.late, cancelledAt: e.at, cancelledBy: e.by, depositState: a.depositState === "held" ? (e.late && e.by === "client" ? "pending" : a.depositState) : a.depositState })
      break
    }
    case "deposit_refunded": upd(s, e.apptId, { depositState: "refunded" }); break
    case "deposit_forfeited": upd(s, e.apptId, { depositState: "forfeited" }); break
    case "deposit_applied": upd(s, e.apptId, { depositState: "applied" }); break
    case "attended": upd(s, e.apptId, { status: "attended" }); break
    case "no_show": upd(s, e.apptId, { status: "no_show" }); break
    case "waitlist_joined": s.entries.set(e.entry.id, { ...e.entry, active: true, joinedAt: e.at }); s.n.w = Math.max(s.n.w, +e.entry.id.slice(1)); break
    case "waitlist_left": { const w = s.entries.get(e.entryId); if (w) w.active = false; break }
    case "offer_sent": {
      s.offers.set(e.offer.id, { ...e.offer, state: "open", sentAt: e.at })
      s.n.o = Math.max(s.n.o, +e.offer.id.slice(1))
      const f = s.freed.get(e.offer.fromApptId)
      if (f) f.tried.push(e.offer.entryId)
      break
    }
    case "offer_accepted": {
      const o = s.offers.get(e.offerId)
      if (o) { o.state = "accepted"; o.endedAt = e.at; const f = s.freed.get(o.fromApptId); if (f) f.done = true; upd(s, o.fromApptId, { refilledBy: e.apptId }) }
      break
    }
    case "offer_declined": { const o = s.offers.get(e.offerId); if (o) { o.state = "declined"; o.endedAt = e.at }; break }
    case "offer_expired": { const o = s.offers.get(e.offerId); if (o) { o.state = "expired"; o.endedAt = e.at }; break }
    case "slot_released": { const f = s.freed.get(e.fromApptId); if (f) f.done = true; break }
    case "message": s.messages.push({ ...e.msg, at: e.at }); s.n.m = Math.max(s.n.m, +e.msg.id.slice(1)); break
  }
  // A cancelled or moved appointment frees its old slot for the waitlist.
  if (e.t === "cancelled" || e.t === "rescheduled") {
    const a = s.appts.get(e.apptId)!
    const slot = e.t === "cancelled" ? { practitionerId: a.practitionerId, start: a.start, end: a.end } : e.slot0
    if (slot) s.freed.set(e.apptId + (e.t === "rescheduled" ? `@${e.at}` : ""), { slot, serviceIds: practitioner(slot.practitionerId).services, tried: [], done: false })
  }
  return s
}

function upd(s: State, id: string, patch: Partial<Appt>) { const a = s.appts.get(id); if (a) Object.assign(a, patch) }

export function fold(events: Ev[]): State {
  const s = empty()
  for (const e of events) apply(s, e)
  return s
}

// ---------- availability ----------

const active = (a: Appt) => a.status === "booked" || a.status === "confirmed"
const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end

export function isFree(s: State, slot: Slot, ignoreId?: string) {
  for (const a of s.appts.values()) if (a.id !== ignoreId && active(a) && a.practitionerId === slot.practitionerId && overlaps(a, slot)) return false
  for (const o of s.offers.values()) if (o.state === "open" && o.slot.practitionerId === slot.practitionerId && overlaps(o.slot, slot)) return false
  return true
}

export function withinHours(slot: Slot) {
  const l = toLocal(slot.start)
  const hrs = CLINIC.hours[l.dow]
  const p = practitioner(slot.practitionerId)
  if (!hrs || !p.days.includes(l.dow)) return false
  return slot.start >= fromLocal(l.y, l.m, l.d, hrs[0]) && slot.end <= fromLocal(l.y, l.m, l.d, hrs[1])
}

/** Free start times on one day for a service, on a 15-minute grid, at least an hour from now. */
export function freeSlots(s: State, serviceId: string, who: string | "any", day: number, now: number): Slot[] {
  const svc = service(serviceId)
  const l = toLocal(day)
  const hrs = CLINIC.hours[l.dow]
  if (!hrs) return []
  const open = fromLocal(l.y, l.m, l.d, hrs[0]), close = fromLocal(l.y, l.m, l.d, hrs[1])
  // Everything already taken that day, by practitioner: bookings and times on hold for the waitlist.
  const busy = new Map<string, { start: number; end: number }[]>()
  const take = (p: string, b: { start: number; end: number }) => { if (b.start < close && b.end > open) busy.set(p, [...(busy.get(p) ?? []), b]) }
  for (const a of s.appts.values()) if (active(a)) take(a.practitionerId, a)
  for (const o of s.offers.values()) if (o.state === "open") take(o.slot.practitionerId, o.slot)
  const out: Slot[] = []
  for (const p of PRACTITIONERS) {
    if ((who !== "any" && p.id !== who) || !p.services.includes(serviceId) || !p.days.includes(l.dow)) continue
    const taken = busy.get(p.id) ?? []
    for (let t = open; t + svc.minutes * MIN <= close; t += 15 * MIN) {
      const slot = { practitionerId: p.id, start: t, end: t + svc.minutes * MIN }
      if (t >= now + HOUR && !taken.some((b) => overlaps(b, slot))) out.push(slot)
    }
  }
  return out.sort((a, b) => a.start - b.start || a.practitionerId.localeCompare(b.practitionerId))
}

// ---------- messages (never the treatment: that's health information) ----------

const first = (n: string) => n.split(" ")[0]
function msg(s: State, at: number, m: Omit<Message, "id">): Ev {
  s.n.m += 1
  return { t: "message", at, msg: { id: `m${s.n.m}`, ...m } }
}
const manage = (id: string) => ({ label: "Confirm, change or cancel", href: `/manage/${id}` })
const ics = (id: string) => ({ label: "Add to calendar", href: `/manage/${id}#calendar` })

// ---------- commands ----------

export class RuleError extends Error {}

export interface BookInput { client: Client; serviceId: string; slot: Slot; acceptedPolicy: boolean; source?: "online" | "waitlist"; via?: "sandbox" | "stripe" }

export function book(s: State, input: BookInput, now: number): Ev[] {
  if (!input.acceptedPolicy) throw new RuleError("The cancellation policy has to be accepted before booking.")
  const svc = service(input.serviceId)
  if (!svc) throw new RuleError("Unknown treatment.")
  const p = practitioner(input.slot.practitionerId)
  if (!p?.services.includes(svc.id)) throw new RuleError(`${p?.name ?? "That practitioner"} doesn't do that treatment.`)
  const slot = { ...input.slot, end: input.slot.start + svc.minutes * MIN }
  if (!withinHours(slot)) throw new RuleError("That time is outside opening hours.")
  if (slot.start < now + (input.source === "waitlist" ? 0 : HOUR)) throw new RuleError("Online bookings need at least an hour's notice.")
  if (!isFree(s, slot)) throw new RuleError("That time was just taken. Please pick another.")
  const id = `a${s.n.a + 1}`
  s.n.a += 1
  const evs: Ev[] = [{ t: "booked", at: now, appt: { id, client: input.client, serviceId: svc.id, practitionerId: p.id, start: slot.start, end: slot.end, deposit: svc.deposit, source: input.source ?? "online", policy: POLICY.version } }]
  if (svc.deposit) evs.push({ t: "deposit_paid", at: now, apptId: id, amount: svc.deposit, via: input.via ?? "sandbox" })
  const free = slot.start - POLICY.freeCancelHours * HOUR
  evs.push(msg(s, now, {
    to: input.client.name, channel: "sms", kind: "booked", apptId: id,
    body: `${CLINIC.name}: you're booked for ${whenLabel(slot.start)} with ${first(p.name)}.${svc.deposit ? ` Deposit $${svc.deposit} paid.` : ""} ${free > now ? `Free changes until ${whenLabel(free)}.` : "This booking is inside the free-change window."}`,
    links: [manage(id), ics(id)],
  }))
  return evs
}

export function confirm(s: State, id: string, now: number): Ev[] {
  const a = need(s, id)
  if (a.status === "confirmed") return []
  if (a.status !== "booked") throw new RuleError("Only an upcoming appointment can be confirmed.")
  if (now >= a.start) throw new RuleError("This appointment has already started.")
  return [{ t: "confirmed", at: now, apptId: id }]
}

export function cancel(s: State, id: string, by: "client" | "clinic", now: number): Ev[] {
  const a = need(s, id)
  if (!active(a)) throw new RuleError("This appointment isn't upcoming, so it can't be cancelled.")
  if (now >= a.start) throw new RuleError("This appointment has already started.")
  const paid = a.depositState === "held" ? a.deposit : 0
  const out = cancelOutcome(a.start, now, paid, by)
  const evs: Ev[] = [{ t: "cancelled", at: now, apptId: id, by, late: out.late }]
  if (out.deposit === "refund") evs.push({ t: "deposit_refunded", at: now, apptId: id, amount: paid, reason: by === "clinic" ? "clinic_cancel" : "early_cancel" })
  evs.push(msg(s, now, { to: a.client.name, channel: "sms", kind: "cancelled", apptId: id, body: `${CLINIC.name}: your appointment on ${whenLabel(a.start)} is cancelled. ${out.text}`, links: [] }))
  return evs
}

export function reschedule(s: State, id: string, slot: Slot, now: number): Ev[] {
  const a = need(s, id)
  if (!active(a)) throw new RuleError("Only an upcoming appointment can be moved.")
  if (a.start - now < POLICY.freeCancelHours * HOUR) throw new RuleError(`Appointments can be moved online up to ${POLICY.freeCancelHours} hours before. Please call the clinic.`)
  const svc = service(a.serviceId)
  const next = { ...slot, end: slot.start + svc.minutes * MIN }
  if (!practitioner(next.practitionerId).services.includes(svc.id) || !withinHours(next)) throw new RuleError("That time isn't available for this treatment.")
  if (next.start < now + HOUR || !isFree(s, next, id)) throw new RuleError("That time was just taken. Please pick another.")
  const slot0 = { practitionerId: a.practitionerId, start: a.start, end: a.end }
  return [
    { t: "rescheduled", at: now, apptId: id, start: next.start, end: next.end, practitionerId: next.practitionerId, slot0 },
    msg(s, now, { to: a.client.name, channel: "sms", kind: "moved", apptId: id, body: `${CLINIC.name}: your appointment has moved to ${whenLabel(next.start)} with ${first(practitioner(next.practitionerId).name)}. Your deposit moves with it.`, links: [manage(id), ics(id)] }),
  ]
}

export function markOutcome(s: State, id: string, outcome: "attended" | "no_show", now: number): Ev[] {
  const a = need(s, id)
  if (!active(a)) throw new RuleError("This appointment already has an outcome.")
  if (now < a.start) throw new RuleError("You can mark an outcome once the appointment time has come.")
  const evs: Ev[] = [{ t: outcome, at: now, apptId: id } as Ev]
  if (a.depositState === "held") evs.push(outcome === "attended" ? { t: "deposit_applied", at: now, apptId: id, amount: a.deposit } : { t: "deposit_forfeited", at: now, apptId: id, amount: a.deposit, reason: "no_show" })
  return evs
}

export function joinWaitlist(s: State, e: Omit<WaitEntry, "id">, now: number): Ev[] {
  if (e.to <= e.from) throw new RuleError("The waitlist window must end after it starts.")
  s.n.w += 1
  const entry = { ...e, id: `w${s.n.w}` }
  return [
    { t: "waitlist_joined", at: now, entry },
    msg(s, now, { to: e.client.name, channel: "sms", kind: "waitlist", body: `${CLINIC.name}: you're on the waitlist for ${relDay(e.from, now)} to ${relDay(e.to - 1, now)}. If a time opens we'll text you, and hold it for you for ${POLICY.holdMinutes} minutes.`, links: [] }),
  ]
}

export function acceptOffer(s: State, offerId: string, now: number): Ev[] {
  const o = s.offers.get(offerId)
  if (!o) throw new RuleError("That offer doesn't exist.")
  if (o.state !== "open" || now > o.expiresAt) throw new RuleError(o.state === "accepted" ? "You've already taken this time." : "Sorry, this offer has ended and the time has gone to the next person.")
  const entry = s.entries.get(o.entryId)!
  // Lift the hold for the length of this check so the booking can take the slot.
  o.state = "accepted"
  let evs: Ev[]
  try { evs = book(s, { client: entry.client, serviceId: o.serviceId, slot: o.slot, acceptedPolicy: true, source: "waitlist" }, now) } finally { o.state = "open" }
  const apptId = (evs[0] as Extract<Ev, { t: "booked" }>).appt.id
  const from = s.appts.get(o.fromApptId)
  const out: Ev[] = [{ t: "offer_accepted", at: now, offerId, apptId }, ...evs, { t: "waitlist_left", at: now, entryId: entry.id, reason: "booked" }]
  if (from && from.depositState === "pending") {
    out.push({ t: "deposit_refunded", at: now, apptId: from.id, amount: from.deposit, reason: "refilled" })
    out.push(msg(s, now, { to: from.client.name, channel: "sms", kind: "refund", apptId: from.id, body: `${CLINIC.name}: good news. Someone on our waitlist took your cancelled time, so your $${from.deposit} deposit has been refunded in full.`, links: [] }))
  }
  return out
}

export function declineOffer(s: State, offerId: string, now: number): Ev[] {
  const o = s.offers.get(offerId)
  if (!o || o.state !== "open") throw new RuleError("This offer isn't open.")
  return [{ t: "offer_declined", at: now, offerId }]
}

function need(s: State, id: string) {
  const a = s.appts.get(id)
  if (!a) throw new RuleError("That appointment doesn't exist.")
  return a
}

// ---------- the clock ----------

function partOk(e: WaitEntry, start: number) {
  const h = toLocal(start).h
  return e.part === "any" || (e.part === "morning" ? h < 12 : h >= 12)
}

/** The next waitlist entry for a freed slot: earliest joined first, matching treatment, practitioner, dates and time of day. */
export function nextCandidate(s: State, key: string) {
  const f = s.freed.get(key)
  if (!f || f.done) return null
  const len = f.slot.end - f.slot.start
  const list = [...s.entries.values()]
    .filter((e) => e.active && !f.tried.includes(e.id) && f.serviceIds.includes(e.serviceId) && service(e.serviceId).minutes * MIN <= len)
    .filter((e) => (e.practitionerId === "any" || e.practitionerId === f.slot.practitionerId) && f.slot.start >= e.from && f.slot.start < e.to && partOk(e, f.slot.start))
    .filter((e) => ![...s.offers.values()].some((o) => o.entryId === e.id && o.state === "open"))
    .filter((e) => ![...s.appts.values()].some((a) => active(a) && a.client.phone === e.client.phone && overlaps(a, f.slot)))
    .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))
  return list[0] ?? null
}

function holdUntil(slotStart: number, now: number) {
  const lead = slotStart - now - HOUR
  return now + Math.max(10 * MIN, Math.min(POLICY.holdMinutes * MIN, lead))
}

export interface AgendaItem { at: number; kind: "reminder" | "hold_ends" | "settle" | "offer" | "appointment"; label: string; run?: () => Ev[] }

/** Everything the engine has queued, due or not: what the demo's "coming up" list shows and what the clock fires. */
export function agenda(s: State, labels = true): AgendaItem[] {
  const out: AgendaItem[] = []
  const L = (f: () => string) => (labels ? f() : "")
  for (const a of s.appts.values()) {
    if (active(a)) {
      for (const r of POLICY.reminders) {
        const at = a.start - r.hours * HOUR
        if (a.reminders.includes(r.id) || at < a.since) continue
        out.push({ at, kind: "reminder", label: L(() => `${r.hours} h reminder to ${a.client.name}`), run: () => reminder(s, a, r.id, at) })
      }
      if (labels) out.push({ at: a.start, kind: "appointment", label: `${a.client.name} is due with ${first(practitioner(a.practitionerId).name)}` })
    }
    // A late cancellation's deposit is settled when the slot starts: refunded if refilled (done at acceptance), kept otherwise.
    if (a.status === "cancelled" && a.depositState === "pending") out.push({ at: a.start, kind: "settle", label: L(() => `${a.client.name}'s $${a.deposit} deposit is kept unless the time is refilled`), run: () => [{ t: "deposit_forfeited", at: a.start, apptId: a.id, amount: a.deposit, reason: "late_cancel" }] })
  }
  const offers = [...s.offers.values()]
  for (const o of offers) if (o.state === "open") out.push({ at: o.expiresAt, kind: "hold_ends", label: L(() => `Hold for ${s.entries.get(o.entryId)?.client.name ?? "waitlist"} ends`), run: () => [{ t: "offer_expired", at: o.expiresAt, offerId: o.id }] })
  for (const [key, f] of s.freed) {
    if (f.done) continue
    const mine = offers.filter((o) => o.fromApptId === key)
    if (mine.some((o) => o.state === "open")) continue
    const freedAt = key.includes("@") ? +key.split("@")[1] : (s.appts.get(key)?.cancelledAt ?? 0)
    const at = Math.max(freedAt, ...mine.map((o) => o.endedAt ?? o.sentAt))
    out.push({ at, kind: "offer", label: "Offer the freed time to the waitlist", run: () => offerNext(s, key, at) })
  }
  return out.sort((a, b) => a.at - b.at)
}

/** The earliest runnable item due at or before `now`. */
function dueAt(s: State, now: number) {
  let best: AgendaItem | null = null
  for (const i of agenda(s, false)) if (i.run && i.at <= now && (!best || i.at < best.at)) best = i
  return best as (AgendaItem & { run: () => Ev[] }) | null
}

/** When the next thing happens after `now`: a reminder, a hold ending, or an appointment starting. */
export function nextAt(s: State, now: number) {
  return agenda(s).find((i) => i.at > now)?.at ?? null
}

function reminder(s: State, a: Appt, rung: string, at: number): Ev[] {
  const rd = relDay(a.start, at)
  const when = `${rd === "Today" ? "today" : rd === "Tomorrow" ? "tomorrow" : `on ${rd}`} at ${timeLabel(a.start)}`
  const freeUntil = a.start - POLICY.freeCancelHours * HOUR
  const body =
    rung === "r48" ? `${CLINIC.name}: a reminder of your appointment ${when}. Please tap to confirm. Free changes until ${whenLabel(freeUntil)}.`
    : rung === "r24" ? (a.status === "confirmed" ? `${CLINIC.name}: see you ${when}.` : `${CLINIC.name}: please confirm your appointment ${when}. Changes from now on keep the deposit, unless the time is refilled.`)
    : `${CLINIC.name}: see you ${when} in ${CLINIC.suburb}. Running late? Call ${CLINIC.phone}.`
  return [{ t: "reminder_sent", at, apptId: a.id, rung }, msg(s, at, { to: a.client.name, channel: "sms", kind: rung, apptId: a.id, body, links: rung === "r2" ? [] : [manage(a.id)] })]
}

function offerNext(s: State, key: string, now: number): Ev[] {
  const f = s.freed.get(key)!
  if (f.slot.start - now < POLICY.minOfferLeadHours * HOUR) return [{ t: "slot_released", at: now, slot: f.slot, fromApptId: key, reason: f.tried.length ? "no_takers" : "too_late" }]
  if (!isFree(s, f.slot)) return [{ t: "slot_released", at: now, slot: f.slot, fromApptId: key, reason: "no_takers" }]
  const e = nextCandidate(s, key)
  if (!e) return [{ t: "slot_released", at: now, slot: f.slot, fromApptId: key, reason: f.tried.length ? "no_takers" : "no_match" }]
  s.n.o += 1
  const offer: Offer = { id: `o${s.n.o}`, entryId: e.id, slot: { ...f.slot, end: f.slot.start + service(e.serviceId).minutes * MIN }, serviceId: e.serviceId, expiresAt: holdUntil(f.slot.start, now), fromApptId: key }
  return [
    { t: "offer_sent", at: now, offer },
    msg(s, now, { to: e.client.name, channel: "sms", kind: "offer", offerId: offer.id, body: `${CLINIC.name}: a time just opened, ${whenLabel(offer.slot.start)} with ${first(practitioner(offer.slot.practitionerId).name)}. It's held for you for ${durationLabel(offer.expiresAt - now)}, until ${timeLabel(offer.expiresAt)}.`, links: [{ label: "Take this time", href: `/offer/${offer.id}` }] }),
  ]
}

/** Fire the single earliest thing due at or before `to`. Returns its events, or none if nothing is due. */
export function step(s: State, to: number, log: Ev[] = []): Ev[] {
  const d = dueAt(s, to)
  if (!d) return []
  const evs = d.run()
  for (const e of evs) { apply(s, e); log.push(e) }
  return evs
}

/** Move the clock from `from` to `to`, appending every event that falls due on the way, in order. */
export function advance(s: State, to: number, log: Ev[] = []): Ev[] {
  const out: Ev[] = []
  for (let guard = 0; guard < 10_000; guard++) {
    const d = dueAt(s, to)
    if (!d) break
    const evs = d.run()
    if (!evs.length) break
    for (const e of evs) { apply(s, e); out.push(e); log.push(e) }
  }
  return out
}

/** Run a command: check it, apply its events, then let anything it triggers (like a waitlist offer) fire. */
export function run(s: State, log: Ev[], evs: Ev[], now: number): Ev[] {
  for (const e of evs) { apply(s, e); log.push(e) }
  return [...evs, ...advance(s, now, log)]
}

export const isActive = active
export { DAY, dayStart }
