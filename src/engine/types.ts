export interface Client { name: string; phone: string; email: string }
export interface Slot { practitionerId: string; start: number; end: number }
export type Channel = "sms" | "email"
export interface Link { label: string; href: string }
export interface Message { id: string; to: string; channel: Channel; kind: string; body: string; links: Link[]; apptId?: string; offerId?: string }
export interface WaitEntry { id: string; client: Client; serviceId: string; practitionerId: string | "any"; from: number; to: number; part: "any" | "morning" | "afternoon" }
export interface Offer { id: string; entryId: string; slot: Slot; serviceId: string; expiresAt: number; fromApptId: string }

export type Ev = { at: number } & (
  | { t: "booked"; appt: { id: string; client: Client; serviceId: string; practitionerId: string; start: number; end: number; deposit: number; source: "online" | "waitlist"; policy: string } }
  | { t: "deposit_paid"; apptId: string; amount: number; via: "sandbox" | "stripe" }
  | { t: "reminder_sent"; apptId: string; rung: string }
  | { t: "confirmed"; apptId: string }
  | { t: "rescheduled"; apptId: string; start: number; end: number; practitionerId: string; slot0: Slot }
  | { t: "cancelled"; apptId: string; by: "client" | "clinic"; late: boolean }
  | { t: "deposit_refunded"; apptId: string; amount: number; reason: "early_cancel" | "clinic_cancel" | "refilled" }
  | { t: "deposit_forfeited"; apptId: string; amount: number; reason: "late_cancel" | "no_show" }
  | { t: "deposit_applied"; apptId: string; amount: number }
  | { t: "attended"; apptId: string }
  | { t: "no_show"; apptId: string }
  | { t: "waitlist_joined"; entry: WaitEntry }
  | { t: "waitlist_left"; entryId: string; reason: "booked" | "removed" | "expired" }
  | { t: "offer_sent"; offer: Offer }
  | { t: "offer_accepted"; offerId: string; apptId: string }
  | { t: "offer_declined"; offerId: string }
  | { t: "offer_expired"; offerId: string }
  | { t: "slot_released"; slot: Slot; fromApptId: string; reason: "no_match" | "too_late" | "no_takers" }
  | { t: "message"; msg: Message }
)
export type EvOf<T extends Ev["t"]> = Extract<Ev, { t: T }>
