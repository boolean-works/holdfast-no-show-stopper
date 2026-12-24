import { practitioner, service } from "@/engine/clinic"
import type { State } from "@/engine/engine"
import { timeLabel, whenLabel } from "@/engine/time"
import type { Ev } from "@/engine/types"

const REASON: Record<string, string> = {
  early_cancel: "cancelled more than 24 h ahead", clinic_cancel: "clinic cancelled", refilled: "waitlist refilled the time",
  late_cancel: "late cancellation, not refilled", no_show: "no-show",
  no_match: "nobody on the waitlist fits", too_late: "less than 2 h away, too late to offer", no_takers: "nobody took it in time",
}

/** One line per event for the log. Front-desk view, so it may name the treatment (messages to clients never do). */
export function describe(e: Ev, s: State): string {
  const who = (id: string) => s.appts.get(id)?.client.name ?? id
  switch (e.t) {
    case "booked": return `${e.appt.id} booked: ${e.appt.client.name}, ${service(e.appt.serviceId).name.toLowerCase()} with ${practitioner(e.appt.practitionerId).name.split(" ")[0]}, ${whenLabel(e.appt.start)}${e.appt.source === "waitlist" ? " (from the waitlist)" : ""}`
    case "deposit_paid": return `$${e.amount} deposit taken for ${e.apptId} (${e.via})`
    case "reminder_sent": return `${e.rung.slice(1)} h reminder sent to ${who(e.apptId)}`
    case "confirmed": return `${who(e.apptId)} confirmed ${e.apptId}`
    case "rescheduled": return `${e.apptId} moved to ${whenLabel(e.start)}`
    case "cancelled": return `${e.apptId} cancelled by ${e.by}${e.by === "client" ? (e.late ? ", inside 24 h" : ", more than 24 h ahead") : ""}`
    case "deposit_refunded": return `$${e.amount} refunded on ${e.apptId}: ${REASON[e.reason]}`
    case "deposit_forfeited": return `$${e.amount} deposit kept on ${e.apptId}: ${REASON[e.reason]}`
    case "deposit_applied": return `$${e.amount} deposit taken off ${who(e.apptId)}'s bill`
    case "attended": return `${who(e.apptId)} arrived for ${e.apptId}`
    case "no_show": return `${who(e.apptId)} didn't arrive for ${e.apptId}`
    case "waitlist_joined": return `${e.entry.client.name} joined the waitlist (${e.entry.id}) for a ${service(e.entry.serviceId).name.toLowerCase()}`
    case "waitlist_left": return `${s.entries.get(e.entryId)?.client.name ?? e.entryId} left the waitlist: ${e.reason}`
    case "offer_sent": return `Offer ${e.offer.id} to ${s.entries.get(e.offer.entryId)?.client.name ?? e.offer.entryId}: ${whenLabel(e.offer.slot.start)}, held until ${timeLabel(e.offer.expiresAt)}`
    case "offer_accepted": return `Offer ${e.offerId} accepted, booked as ${e.apptId}`
    case "offer_declined": return `Offer ${e.offerId} declined`
    case "offer_expired": return `Offer ${e.offerId} hold ran out`
    case "slot_released": return `Freed time ${whenLabel(e.slot.start)} released: ${REASON[e.reason]}`
    case "message": return `SMS to ${e.msg.to} (${e.msg.kind})`
  }
}
