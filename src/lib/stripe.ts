import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Stripe adapter over the REST API (no SDK). On only when STRIPE_SECRET_KEY is set; the webhook also needs
 * STRIPE_WEBHOOK_SECRET. Not yet tested against a real Stripe account.
 */
export const stripeOn = () => !!process.env.STRIPE_SECRET_KEY

function form(obj: Record<string, string | number>) {
  return new URLSearchParams(Object.entries(obj).map(([k, v]) => [k, String(v)])).toString()
}

async function call(path: string, method: "GET" | "POST", body?: Record<string, string | number>) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: body ? form(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  })
  const json = await r.json()
  if (!r.ok) throw new Error(`Stripe ${r.status}: ${json?.error?.message ?? "error"}`)
  return json
}

/** A Checkout Session for a deposit in AUD. The line item names the clinic, never the treatment. */
export function createDepositCheckout(o: { amountAud: number; ref: string; origin: string; clinic: string }) {
  return call("checkout/sessions", "POST", {
    mode: "payment",
    "line_items[0][quantity]": 1,
    "line_items[0][price_data][currency]": "aud",
    "line_items[0][price_data][unit_amount]": Math.round(o.amountAud * 100),
    "line_items[0][price_data][product_data][name]": `Appointment deposit, ${o.clinic}`,
    "metadata[ref]": o.ref,
    "payment_intent_data[metadata][ref]": o.ref,
    success_url: `${o.origin}/book?paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${o.origin}/book?cancelled=1`,
  })
}

export const getCheckout = (id: string) => call(`checkout/sessions/${encodeURIComponent(id)}`, "GET")
export const refund = (paymentIntent: string, amountAud: number) => call("refunds", "POST", { payment_intent: paymentIntent, amount: Math.round(amountAud * 100) })

/** Stripe-Signature: t=<unix>,v1=<hex hmac of "t.body">. Rejects stale timestamps to stop replays. */
export function verifyWebhook(raw: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), tolerance = 300) {
  if (!header) return false
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]))
  const t = Number(parts.t)
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3))
  if (!t || !sigs.length || Math.abs(nowSec - t) > tolerance) return false
  const expected = createHmac("sha256", secret).update(`${t}.${raw}`).digest()
  return sigs.some((s) => { const b = Buffer.from(s, "hex"); return b.length === expected.length && timingSafeEqual(b, expected) })
}
