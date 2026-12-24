import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { DEMO_START } from "./clinic"
import { fold } from "./engine"
import { fold as foldLine, googleLink, ics } from "./ics"
import { seed } from "./seed"
import { stats } from "./stats"
import { addLocalDays, fromLocal, HOUR, timeLabel, toLocal, whenLabel } from "./time"

describe("Melbourne time", () => {
  it("handles daylight saving both ways", () => {
    // AEDT (UTC+11) in February, AEST (UTC+10) in June.
    assert.equal(new Date(fromLocal(2027, 2, 1, 8)).toISOString(), "2027-01-31T21:00:00.000Z")
    assert.equal(new Date(fromLocal(2027, 6, 1, 8)).toISOString(), "2027-05-31T22:00:00.000Z")
    // DST ends 3am Sunday 4 April 2027: a day-step across it keeps the wall-clock time.
    const before = fromLocal(2027, 4, 3, 9)
    assert.equal(toLocal(addLocalDays(before, 1)).h, 9)
    assert.equal(addLocalDays(before, 1) - before, 25 * HOUR)
    assert.equal(whenLabel(fromLocal(2027, 2, 2, 14, 30)), "Tue 2 Feb, 2:30pm")
    assert.equal(timeLabel(fromLocal(2027, 2, 2, 0, 5)), "12:05am")
  })
})

describe("calendar invite", () => {
  const a = { id: "a7", start: fromLocal(2027, 2, 3, 10), end: fromLocal(2027, 2, 3, 11), practitionerId: "isla", origin: "https://example.test", now: DEMO_START }
  it("is valid RFC 5545 with UTC times and no treatment", () => {
    const text = ics(a)
    assert.ok(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"))
    assert.ok(text.endsWith("END:VCALENDAR\r\n"))
    assert.ok(!/[^\r]\n/.test(text), "every line ends in CRLF")
    assert.match(text, /DTSTART:20270202T230000Z/)
    assert.match(text, /DTEND:20270203T000000Z/)
    assert.match(text, /SUMMARY:Appointment at Tidewell Skin Clinic/)
    assert.match(text, /UID:a7@holdfast-no-show-stopper/)
    assert.doesNotMatch(text.toLowerCase(), /facial|peel|microderm|led light/)
    for (const line of text.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, `line too long: ${line}`)
  })
  it("folds long lines and escapes commas", () => {
    const long = "DESCRIPTION:" + "x".repeat(200)
    const folded = foldLine(long)
    assert.equal(folded.replace(/\r\n /g, ""), long)
    assert.ok(folded.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75))
    assert.match(ics(a), /LOCATION:Tidewell Skin Clinic\\, Richmond\\, Melbourne VIC/)
    assert.match(ics({ ...a, cancelled: true, sequence: 2 }), /METHOD:CANCEL[\s\S]*SEQUENCE:2[\s\S]*STATUS:CANCELLED/)
    assert.match(googleLink(a), /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/)
  })
})

describe("sample history", () => {
  const sd = seed()
  it("is deterministic and ends at the demo start", () => {
    const again = seed()
    assert.equal(again.events.length, sd.events.length)
    assert.deepEqual(again.events.at(-1), sd.events.at(-1))
    assert.ok(sd.events.every((e) => e.at <= DEMO_START))
    assert.ok(sd.events.length > 1000)
  })
  it("uses only reserved fictional phone numbers and example.com emails", () => {
    const s = fold(sd.events)
    for (const a of s.appts.values()) {
      assert.match(a.client.phone, /^0491 57[0-9] [0-9]{3}$/)
      assert.match(a.client.email, /@example\.com$/)
    }
  })
  it("dashboard numbers reconcile with the log", () => {
    const st = stats(sd.events, sd.from, sd.end)
    const inW = sd.events.filter((e) => e.at >= sd.from && e.at < sd.end)
    assert.equal(st.noShows, inW.filter((e) => e.t === "no_show").length)
    assert.equal(st.attended, inW.filter((e) => e.t === "attended").length)
    assert.equal(st.noShowRate, st.noShows / (st.noShows + st.attended))
    assert.equal(st.refilled, inW.filter((e) => e.t === "offer_accepted").length)
    assert.equal(st.weeks.filter((w) => !w.partial).length, 4)
    assert.equal(st.weeks.reduce((x, w) => x + w.noShows, 0), st.noShows)
    assert.ok(st.refilled <= st.freed)
    assert.equal(st.forfeitedFor.noShow + st.forfeitedFor.lateCancel, st.deposits.forfeited)
    // Every refill refunds a late canceller's deposit or replaces an early cancellation: never both kept and refilled.
    const s = fold(sd.events)
    for (const a of s.appts.values()) if (a.refilledBy && a.late) assert.equal(a.depositState === "forfeited", false)
  })
})
