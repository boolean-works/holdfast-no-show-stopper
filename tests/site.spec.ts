import { expect, test, type Page } from "@playwright/test"
import { audit, noSidewaysScroll, PAGES, ready, tapTargets } from "./helpers"

for (const path of PAGES) {
  test(`${path}: loads, fits, 44px targets, passes axe`, async ({ page }) => {
    const res = await page.goto(path)
    expect(res?.status()).toBe(200)
    await expect(page.locator("h1").first()).toBeVisible()
    await expect(page.getByText("Holdfast is a Boolean Works product")).toBeVisible()
    await expect(page.getByText("Business details shown are sample content.")).toBeVisible()
    if (["/book", "/demo", "/dashboard"].includes(path)) await ready(page)
    await noSidewaysScroll(page)
    await tapTargets(page)
    await audit(page)
  })
}

test("home: the outcome and labelled sample numbers are on the first screen", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fewer empty appointments.")
  await expect(page.getByRole("link", { name: "Run the demo clock" })).toBeInViewport()
  await expect(page.getByText(/Sample history: scripted bookings/)).toBeVisible()
  await expect(page.locator(".kpis")).toContainText("No-show rate")
})

test("book: rules shown before payment, policy must be ticked, booking lands in the outbox without the treatment", async ({ page }) => {
  await page.goto("/book")
  await ready(page)
  await page.getByText("Signature facial · 60 min · $165").click()
  await page.getByRole("button", { name: "Next: pick a time" }).click()
  await page.getByRole("group", { name: "Day" }).getByRole("button").nth(1).click()
  await page.getByRole("group", { name: "Time" }).getByRole("button").first().click()
  await page.getByRole("button", { name: "Next: your details" }).click()
  await page.getByLabel("Name").fill("Pat Example")
  await page.getByRole("button", { name: "Next: policy and deposit" }).click()
  await expect(page.getByRole("heading", { name: "Deposit and refund rules" })).toBeVisible()
  await expect(page.getByText("Deposit today $40")).toBeVisible()
  const pay = page.getByRole("button", { name: "Pay $40 deposit (sandbox) and book" })
  await expect(pay).toBeDisabled()
  await page.getByText(/I've read and accept the cancellation policy/).click()
  await pay.click()
  await expect(page.getByRole("heading", { name: "You're booked" })).toBeVisible()
  const ics = page.getByRole("link", { name: /Add to calendar/ })
  const href = await ics.getAttribute("href")
  const r = await page.request.get(href!)
  expect(r.headers()["content-type"]).toContain("text/calendar")
  const body = await r.text()
  expect(body).toContain("SUMMARY:Appointment at Tidewell Skin Clinic")
  expect(body.toLowerCase()).not.toContain("facial")
  await page.goto("/demo#outbox")
  await ready(page)
  const sms = page.locator("#outbox li").first()
  await expect(sms).toContainText("To Pat Example")
  await expect(sms).toContainText("Deposit $40 paid")
  await expect(sms).not.toContainText(/facial/i)
})

/** Cancel today's appointments (inside 24 h, at least 2 h away) as the client until one is offered to the waitlist. */
async function cancelUntilOffered(page: Page) {
  const rows = page.locator("#desk li").filter({ hasText: /^Today/ }).filter({ hasText: /\$\d+ deposit/ })
  for (let i = 0; i < 12; i++) {
    const row = rows.nth(i)
    if (!(await row.count())) return null
    const when = (await row.innerText()).match(/Today (\d+):(\d+)(am|pm)/)
    if (!when) continue
    const h = (+when[1] % 12) + (when[3] === "pm" ? 12 : 0)
    if (h < 11) continue
    await row.getByRole("button", { name: "Client cancels" }).click()
    await expect(row.getByText(/within 24 hours, so the \$\d+ deposit is kept, unless someone on the waitlist takes the time/)).toBeVisible()
    await row.getByRole("button", { name: "Confirm cancellation" }).click()
    const flash = await page.getByRole("status").filter({ hasText: /Cancelled/ }).innerText()
    const m = flash.match(/went straight to (.+?) on the waitlist/)
    if (m) return m[1]
  }
  return null
}

test("demo: a late cancellation goes to the waitlist with a hold; accepting refills it and refunds the deposit", async ({ page }) => {
  await page.goto("/demo")
  await ready(page)
  await page.getByRole("button", { name: "+1 day" }).click()
  const who = await cancelUntilOffered(page)
  expect(who, "a late cancellation reached someone on the waitlist").toBeTruthy()
  await page.getByRole("tab", { name: /Waitlist/ }).click()
  await page.getByRole("link", { name: `Open the offer as ${who!.split(" ")[0]}` }).click()
  await expect(page.getByRole("heading", { name: "A time opened up" })).toBeVisible()
  await expect(page.getByText(/Held for you until/)).toBeVisible()
  await expect(page.getByRole("heading", { name: "Deposit and refund rules" })).toBeVisible()
  await page.getByText(/I accept the cancellation policy/).click()
  await page.getByRole("button", { name: /take it|Take this time/ }).click()
  await expect(page.getByRole("heading", { name: "It's yours" })).toBeVisible()
  await page.goto("/demo")
  await ready(page)
  await expect(page.locator("#log")).toContainText("waitlist refilled the time")
  await expect(page.locator("#outbox")).toContainText("deposit has been refunded in full")
})

test("demo: an untaken hold moves to the next person, and reset puts everything back", async ({ page }) => {
  await page.goto("/demo")
  await ready(page)
  await page.getByRole("button", { name: "+1 day" }).click()
  const who = await cancelUntilOffered(page)
  expect(who).toBeTruthy()
  await page.getByRole("button", { name: "+30 min" }).click()
  await expect(page.locator("#log")).toContainText("hold ran out")
  await page.getByRole("button", { name: "Reset demo" }).click()
  await expect(page.getByTestId("clock")).toHaveText("Mon 1 Feb, 8:00am")
  await expect(page.getByText("Nothing changed yet.")).toBeVisible()
})

test("clock: next event fires the 24-hour reminders, which never name a treatment", async ({ page }) => {
  await page.goto("/demo")
  await ready(page)
  await page.getByRole("button", { name: "Next event" }).first().click()
  await expect(page.getByTestId("clock")).toHaveText("Mon 1 Feb, 9:00am")
  const latest = page.locator("#outbox li").first()
  await expect(latest).toContainText(/reminder|confirm your appointment|see you/i)
  const all = await page.locator("#outbox").innerText()
  expect(all).not.toMatch(/\b(facial|peel|microdermabrasion|LED|consultation)\b/i)
})

test("dashboard: counts change when the visitor marks a no-show", async ({ page }) => {
  await page.goto("/dashboard")
  await ready(page)
  const before = await page.getByText(/no-shows in \d+ appointments/).innerText()
  await page.goto("/demo")
  await ready(page)
  await page.getByRole("button", { name: "+1 day" }).click()
  await page.getByRole("tab", { name: /Needs an outcome/ }).click()
  await page.getByRole("button", { name: "No-show" }).first().click()
  await expect(page.locator("#log")).toContainText("didn't arrive")
  await page.goto("/dashboard")
  await ready(page)
  await expect(page.getByText("Includes what you did on the demo clock.")).toBeVisible()
  const after = await page.getByText(/no-shows in \d+ appointments/).innerText()
  const n = (s: string) => Number(s.match(/^(\d+)/)![1])
  expect(n(after)).toBe(n(before) + 1)
})

test("api: health reports adapters, ics rejects bad input, Stripe routes stay off without keys", async ({ request }) => {
  const h = await (await request.get("/api/health")).json()
  expect(h).toMatchObject({ ok: true, messaging: "outbox-only" })
  expect((await request.get("/api/ics?id=a1&start=1&end=2&p=isla")).status()).toBe(400)
  expect((await request.get("/api/ics?id=a1&start=1801530000000&end=1801533600000&p=nobody")).status()).toBe(400)
  if (!h.stripe) {
    expect((await request.post("/api/deposit/checkout", { data: { serviceId: "facial", ref: "hf-test-123" } })).status()).toBe(409)
    expect((await request.post("/api/stripe/webhook", { data: "{}" })).status()).toBe(404)
    expect((await request.post("/api/deposit/refund", { data: {} })).status()).toBe(404)
  }
  const robots = await (await request.get("/robots.txt")).text()
  expect(robots).toContain("Disallow: /api/")
})
