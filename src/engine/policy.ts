import { HOUR } from "./time"

/** The clinic's written policy. Shown before payment and accepted at booking; the engine applies exactly these numbers. */
export const POLICY = {
  version: "2027-01",
  freeCancelHours: 24,
  minOfferLeadHours: 2,
  holdMinutes: 30,
  reminders: [
    { id: "r48", hours: 48, label: "48 hours before" },
    { id: "r24", hours: 24, label: "24 hours before" },
    { id: "r2", hours: 2, label: "2 hours before" },
  ],
  noShowGraceMinutes: 15,
}

export const POLICY_POINTS = [
  "A deposit holds your appointment. It's part of the price, not an extra charge, and comes off your bill on the day.",
  `Cancel or move your appointment up to ${POLICY.freeCancelHours} hours before and your deposit is refunded in full, or moved to the new time.`,
  `Cancel within ${POLICY.freeCancelHours} hours, or don't arrive, and we keep the deposit to cover the empty appointment. We never charge more than the deposit.`,
  "If someone on our waitlist takes your cancelled time, we refund your deposit in full, because the appointment wasn't lost.",
  "If we have to cancel, you get the whole deposit back.",
  "Reminders and links come by text and email. They never mention your treatment.",
]

export type CancelOutcome = { late: boolean; deposit: "refund" | "forfeit" | "none"; text: string }

/** What cancelling now would mean for the deposit. Refills are settled later (see refundOnRefill). */
export function cancelOutcome(start: number, now: number, deposit: number, by: "client" | "clinic"): CancelOutcome {
  if (!deposit) return { late: start - now < POLICY.freeCancelHours * HOUR, deposit: "none", text: "No deposit was paid, so there's nothing to refund." }
  if (by === "clinic") return { late: false, deposit: "refund", text: `The clinic cancelled, so the $${deposit} deposit is refunded in full.` }
  const late = start - now < POLICY.freeCancelHours * HOUR
  return late
    ? { late, deposit: "forfeit", text: `This is within ${POLICY.freeCancelHours} hours, so the $${deposit} deposit is kept, unless someone on the waitlist takes the time, in which case it's refunded in full.` }
    : { late, deposit: "refund", text: `This is more than ${POLICY.freeCancelHours} hours ahead, so the $${deposit} deposit is refunded in full.` }
}
