import { CLINIC, practitioner } from "./clinic"

/**
 * An RFC 5545 calendar invite. Times are written in UTC, so no VTIMEZONE block is needed and every calendar app
 * shows the right local time. The summary never names the treatment: a calendar is often shared or synced.
 */
export interface IcsInput { id: string; start: number; end: number; practitionerId: string; sequence?: number; cancelled?: boolean; origin: string; now: number }

const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n")

/** Lines longer than 75 octets are folded with CRLF + space (RFC 5545 §3.1). */
export function fold(line: string) {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const out: string[] = []
  let cur = ""
  let len = 0
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; len = 0 }
    cur += ch; len += n
  }
  out.push(cur)
  return out.join("\r\n ")
}

export function ics(a: IcsInput) {
  const who = practitioner(a.practitionerId)
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Boolean Works//Holdfast//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${a.cancelled ? "CANCEL" : "PUBLISH"}`,
    "BEGIN:VEVENT",
    `UID:${a.id}@holdfast-no-show-stopper`,
    `DTSTAMP:${stamp(a.now)}`,
    `DTSTART:${stamp(a.start)}`,
    `DTEND:${stamp(a.end)}`,
    `SEQUENCE:${a.sequence ?? 0}`,
    `STATUS:${a.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${esc(`Appointment at ${CLINIC.name}`)}`,
    `LOCATION:${esc(`${CLINIC.name}, ${CLINIC.suburb}, ${CLINIC.city} VIC`)}`,
    `DESCRIPTION:${esc(`With ${who.name}. To confirm, move or cancel: ${a.origin}/manage/${a.id}\nPhone ${CLINIC.phone}.`)}`,
    `URL:${a.origin}/manage/${a.id}`,
    ...(a.cancelled ? [] : ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`Appointment at ${CLINIC.name}`)}`, "TRIGGER:-PT2H", "END:VALARM"]),
    "END:VEVENT",
    "END:VCALENDAR",
  ]
  return lines.map(fold).join("\r\n") + "\r\n"
}

/** A Google Calendar "add event" link with the same details. */
export function googleLink(a: Omit<IcsInput, "now" | "sequence" | "cancelled">) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `Appointment at ${CLINIC.name}`,
    dates: `${stamp(a.start)}/${stamp(a.end)}`,
    details: `With ${practitioner(a.practitionerId).name}. Manage: ${a.origin}/manage/${a.id}`,
    location: `${CLINIC.name}, ${CLINIC.suburb}, ${CLINIC.city} VIC`,
  })
  return `https://calendar.google.com/calendar/render?${q}`
}
