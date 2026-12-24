/**
 * Screenshots and cover images, from a running site.
 *   BASE_URL=https://holdfast-no-show-stopper.vercel.app pnpm shots
 *   pnpm shots compose     (re-compose covers from existing screenshots)
 */
import { chromium, type Browser, type BrowserContextOptions, type Page } from "@playwright/test"
import { copyFile, mkdir } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3995"
const HOST = "holdfast-no-show-stopper.vercel.app"
const ROOT = process.cwd()
const OUT = path.join(ROOT, "screenshots")
const UPWORK = path.join(ROOT, "upwork")

async function go(page: Page, url: string) {
  await page.goto(BASE + url, { waitUntil: "domcontentloaded" })
  await page.getByRole("heading", { level: 1 }).first().waitFor()
  await page.waitForLoadState("networkidle").catch(() => {})
  await page.addStyleTag({ content: "nextjs-portal{display:none!important} *{caret-color:transparent!important}" })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
}
const ready = (page: Page) => page.getByRole("button", { name: "Next event" }).first().waitFor({ state: "visible" }).then(() => page.waitForFunction(() => !document.querySelector(".clock-strip button[disabled]")))
const shot = async (page: Page, name: string) => { await page.mouse.move(0, 0); await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await page.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log("  ✓", name) }
async function scrollTo(page: Page, selector: string, offset = 24) {
  await page.locator(selector).first().evaluate((el, o) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - o), offset)
  await page.waitForTimeout(300)
}

/** Move to Tuesday 8am and cancel a late appointment (11am or later) until one goes to the waitlist. Returns the offer link. */
async function lateCancel(page: Page, move = true) {
  if (move) await page.getByRole("button", { name: "+1 day" }).click()
  const rows = page.locator("#desk li").filter({ hasText: /^Today/ }).filter({ hasText: /\$\d+ deposit/ })
  for (let i = 0; i < 12; i++) {
    const row = rows.nth(i)
    const m = (await row.innerText()).match(/Today (\d+):(\d+)(am|pm)/)
    if (!m || (+m[1] % 12) + (m[3] === "pm" ? 12 : 0) < 11) continue
    await row.getByRole("button", { name: "Client cancels" }).click()
    await row.getByRole("button", { name: "Confirm cancellation" }).click()
    if (/went straight to/.test(await page.getByRole("status").filter({ hasText: /Cancelled/ }).innerText())) break
  }
  await page.getByRole("tab", { name: /Waitlist/ }).click()
  return page.getByRole("link", { name: /Open the offer as/ }).first().getAttribute("href")
}

async function bookToRules(page: Page) {
  await go(page, "/book")
  await ready(page)
  await page.getByText("Signature facial · 60 min · $165").click()
  await page.getByRole("button", { name: "Next: pick a time" }).click()
  await page.getByRole("group", { name: "Day" }).getByRole("button").nth(1).click()
  await page.getByRole("group", { name: "Time" }).getByRole("button").nth(3).click()
  await page.getByRole("button", { name: "Next: your details" }).click()
  await page.getByLabel("Name").fill("Sam Example")
  await page.getByRole("button", { name: "Next: policy and deposit" }).click()
  await page.getByText(/I've read and accept the cancellation policy/).click()
}

async function desktop(browser: Browser) {
  console.log("desktop")
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" })
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "desktop-home")
  await go(page, "/demo")
  await ready(page)
  await scrollTo(page, "#controls", 16)
  await shot(page, "desktop-demo")
  const offer = await lateCancel(page)
  await scrollTo(page, "[role=status]", 16)
  await shot(page, "desktop-demo-offer")
  await scrollTo(page, "#outbox", 16)
  await shot(page, "desktop-outbox")
  await go(page, offer!)
  await ready(page)
  await shot(page, "desktop-offer")
  await bookToRules(page)
  await scrollTo(page, "h2:text('Before you pay')", 140)
  await shot(page, "desktop-book-rules")
  await go(page, "/demo")
  await ready(page)
  await page.getByRole("button", { name: "Reset demo" }).click()
  await go(page, "/dashboard")
  await ready(page)
  await shot(page, "desktop-dashboard")
  await scrollTo(page, "#weekly-h", 24)
  await shot(page, "desktop-dashboard-weeks")
  await go(page, "/policy")
  await shot(page, "desktop-policy")
  await ctx.close()
}

const phoneCtx: BrowserContextOptions = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
}

async function mobile(browser: Browser) {
  console.log("mobile")
  const ctx = await browser.newContext(phoneCtx)
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "mobile-home")
  await go(page, "/demo")
  await ready(page)
  await page.getByRole("button", { name: "+1 day" }).click()
  await scrollTo(page, "#outbox", 8)
  await shot(page, "mobile-outbox")
  const offer = await lateCancel(page, false)
  await go(page, offer!)
  await ready(page)
  await scrollTo(page, "h1", 64)
  await shot(page, "mobile-offer")
  await bookToRules(page)
  await scrollTo(page, "h2:text('Before you pay')", 12)
  await shot(page, "mobile-book-rules")
  await go(page, "/demo")
  await ready(page)
  await page.getByRole("button", { name: "Reset demo" }).click()
  await go(page, "/dashboard")
  await ready(page)
  await scrollTo(page, ".stat-grid", 8)
  await shot(page, "mobile-dashboard")
  await ctx.close()
}

async function compose(browser: Browser) {
  console.log("compose")
  const html = pathToFileURL(path.join(ROOT, "scripts", "cover.html")).href
  const frame = (shot: string, code: string, title: string, sub: string, out: string, url: string) =>
    ({ mode: "frame", out: path.join(UPWORK, out), w: 1600, h: 1200, q: { shot, code, title, sub, url: `${HOST}${url}` } })
  const jobs: { mode: string; out: string; w: number; h: number; q?: Record<string, string> }[] = [
    { mode: "cover", out: path.join(OUT, "cover.png"), w: 1600, h: 1200 },
    { mode: "og", out: path.join(ROOT, "public", "og.png"), w: 1200, h: 630 },
    frame("desktop-demo-offer", "02", "A late cancellation goes straight to the waitlist, held for 30 minutes",
      "The first person whose treatment, practitioner, dates and time of day fit gets a text. If the hold runs out, the next person does. Moved with a labelled demo clock.", "02-waitlist.png", "/demo"),
    frame("desktop-offer", "03", "The first to accept gets the time, and the canceller's deposit is refunded",
      "The offer shows the hold, the price including GST and the deposit and refund rules before anything is paid.", "03-offer.png", "/offer"),
    frame("desktop-book-rules", "04", "Deposit and refund rules shown before payment, the policy ticked at booking",
      "About a quarter of the price, never more than the deposit kept, refunded whenever the time is refilled. Stripe adapter, sandbox until keys are set.", "04-booking.png", "/book"),
    frame("desktop-dashboard", "05", "No-show rate, refilled slots and deposits held, counted from the event log",
      "Each number has its formula on the page. The sample history is scripted bookings run through the same engine, labelled as random draws, not clinic data.", "05-dashboard.png", "/dashboard"),
    { mode: "phones", out: path.join(UPWORK, "06-mobile.png"), w: 1600, h: 1200,
      q: { shots: "mobile-outbox,mobile-offer,mobile-book-rules", code: "06", title: "A 48, 24 and 2-hour reminder ladder that never names the treatment",
        sub: "One-tap confirm, move and cancel links and a calendar invite. Appointment details are health information under the Australian Privacy Principles." } },
    frame("desktop-policy", "07", "A written policy, with the reasons for its numbers",
      "Single GST-inclusive prices, deposits well under the real loss, and sources on the Australian Consumer Law, privacy and spam rules, with the date checked.", "07-policy.png", "/policy"),
  ]
  for (const job of jobs) {
    const ctx = await browser.newContext({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(`${html}?${new URLSearchParams({ mode: job.mode, ...(job.q ?? {}) })}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => [...document.images].every((i) => i.complete))
    await page.waitForTimeout(500)
    await page.screenshot({ path: job.out })
    await ctx.close()
    console.log("  ✓", path.relative(ROOT, job.out))
  }
  await copyFile(path.join(OUT, "cover.png"), path.join(UPWORK, "01-cover.png"))
}

async function main() {
  const only = process.argv[2]
  await mkdir(OUT, { recursive: true })
  await mkdir(UPWORK, { recursive: true })
  const browser = await chromium.launch()
  if (!only || only === "screens") { await desktop(browser); await mobile(browser) }
  if (!only || only === "compose") await compose(browser)
  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
