import { service } from "./clinic"
import { fold, isActive } from "./engine"
import { addLocalDays, dayStart } from "./time"
import type { Ev } from "./types"

/**
 * Every dashboard number comes from the event log and nothing else: count the events in a window, look up prices
 * for the appointments they belong to. No stored totals, so the dashboard can't drift from what happened.
 */
export interface Week { start: number; partial: boolean; attended: number; noShows: number; cancelled: number; refilled: number }
export interface Stats {
  from: number; to: number
  booked: number; attended: number; noShows: number; noShowRate: number
  cancelled: { early: number; late: number; clinic: number }
  freed: number; refilled: number; refillRate: number; refilledValue: number
  offers: { sent: number; accepted: number; declined: number; expired: number; medianMinutesToAccept: number | null }
  deposits: { taken: number; applied: number; forfeited: number; refunded: number; heldNow: number; heldNowCount: number }
  forfeitedFor: { noShow: number; lateCancel: number }
  reminders: { sent: number; confirmed: number; confirmRate: number }
  lostValue: number
  weeks: Week[]
}

export function stats(events: Ev[], from: number, to: number): Stats {
  const s = fold(events.filter((e) => e.at <= to))
  const inW = (e: Ev) => e.at >= from && e.at <= to
  const evs = events.filter(inW)
  const price = (apptId: string) => { const a = s.appts.get(apptId); return a ? service(a.serviceId).price : 0 }
  const n = (t: Ev["t"]) => evs.filter((e) => e.t === t).length
  const sum = (t: "deposit_paid" | "deposit_applied" | "deposit_forfeited" | "deposit_refunded") => evs.reduce((x, e) => x + (e.t === t ? e.amount : 0), 0)

  const attended = n("attended"), noShows = n("no_show")
  const cancels = evs.filter((e): e is Extract<Ev, { t: "cancelled" }> => e.t === "cancelled")
  const accepted = evs.filter((e): e is Extract<Ev, { t: "offer_accepted" }> => e.t === "offer_accepted")
  const sentAt = new Map(events.filter((e): e is Extract<Ev, { t: "offer_sent" }> => e.t === "offer_sent").map((e) => [e.offer.id, e.at]))
  const waits = accepted.map((e) => (e.at - (sentAt.get(e.offerId) ?? e.at)) / 60_000).sort((a, b) => a - b)
  // A slot counts as freed when its cancellation or move came early enough to offer it (or it was offered).
  const freedKeys = new Set<string>()
  for (const e of evs) if (e.t === "offer_sent") freedKeys.add(e.offer.fromApptId)
  for (const e of evs) if (e.t === "slot_released" && e.reason !== "too_late") freedKeys.add(e.fromApptId)
  const refilled = accepted.length
  const remindersSent = evs.filter((e) => e.t === "reminder_sent" && (e.rung === "r48" || e.rung === "r24"))
  const remindedIds = new Set(remindersSent.map((e) => (e as Extract<Ev, { t: "reminder_sent" }>).apptId))
  const confirmedIds = new Set(events.filter((e) => e.t === "confirmed" && e.at < to && remindedIds.has(e.apptId)).map((e) => (e as Extract<Ev, { t: "confirmed" }>).apptId))
  const forf = evs.filter((e): e is Extract<Ev, { t: "deposit_forfeited" }> => e.t === "deposit_forfeited")
  const held = [...s.appts.values()].filter((a) => isActive(a) && a.depositState === "held" && a.start >= to)

  const weeks: Week[] = []
  for (let w = dayStart(from); w < to; w = addLocalDays(w, 7)) {
    const we = Math.min(addLocalDays(w, 7), to)
    const x = events.filter((e) => e.at >= w && (e.at < we || (we === to && e.at === to)))
    weeks.push({ start: w, partial: we - w < 7 * 86_400_000 - 2 * 3_600_000, attended: x.filter((e) => e.t === "attended").length, noShows: x.filter((e) => e.t === "no_show").length, cancelled: x.filter((e) => e.t === "cancelled").length, refilled: x.filter((e) => e.t === "offer_accepted").length })
  }
  const lost = evs.filter((e) => e.t === "no_show").reduce((x, e) => x + price((e as Extract<Ev, { t: "no_show" }>).apptId), 0)
    + evs.filter((e) => e.t === "slot_released").reduce((x, e) => x + price((e as Extract<Ev, { t: "slot_released" }>).fromApptId.split("@")[0]), 0)

  return {
    from, to,
    booked: n("booked"), attended, noShows, noShowRate: attended + noShows ? noShows / (attended + noShows) : 0,
    cancelled: { early: cancels.filter((c) => !c.late && c.by === "client").length, late: cancels.filter((c) => c.late && c.by === "client").length, clinic: cancels.filter((c) => c.by === "clinic").length },
    freed: freedKeys.size, refilled, refillRate: freedKeys.size ? refilled / freedKeys.size : 0,
    refilledValue: accepted.reduce((x, e) => x + price(e.apptId), 0),
    offers: { sent: n("offer_sent"), accepted: refilled, declined: n("offer_declined"), expired: n("offer_expired"), medianMinutesToAccept: waits.length ? Math.round(waits[Math.floor((waits.length - 1) / 2)]) : null },
    deposits: { taken: sum("deposit_paid"), applied: sum("deposit_applied"), forfeited: sum("deposit_forfeited"), refunded: sum("deposit_refunded"), heldNow: held.reduce((x, a) => x + a.deposit, 0), heldNowCount: held.length },
    forfeitedFor: { noShow: forf.filter((e) => e.reason === "no_show").reduce((x, e) => x + e.amount, 0), lateCancel: forf.filter((e) => e.reason === "late_cancel").reduce((x, e) => x + e.amount, 0) },
    reminders: { sent: evs.filter((e) => e.t === "reminder_sent").length, confirmed: confirmedIds.size, confirmRate: remindedIds.size ? confirmedIds.size / remindedIds.size : 0 },
    lostValue: lost,
    weeks,
  }
}
