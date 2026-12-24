import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { describe, it } from "node:test"
import { verifyWebhook } from "./stripe"

describe("Stripe webhook signature", () => {
  const secret = "whsec_test_secret"
  const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" })
  const sign = (t: number, b = body, s = secret) => `t=${t},v1=${createHmac("sha256", s).update(`${t}.${b}`).digest("hex")}`
  const now = 1_800_000_000
  it("accepts a correct, fresh signature", () => assert.equal(verifyWebhook(body, sign(now), secret, now), true))
  it("rejects a tampered body, the wrong secret, a stale timestamp and a missing header", () => {
    assert.equal(verifyWebhook(body + " ", sign(now), secret, now), false)
    assert.equal(verifyWebhook(body, sign(now, body, "whsec_other"), secret, now), false)
    assert.equal(verifyWebhook(body, sign(now - 301), secret, now), false)
    assert.equal(verifyWebhook(body, null, secret, now), false)
    assert.equal(verifyWebhook(body, "t=abc,v1=00", secret, now), false)
  })
  it("accepts when any of several v1 signatures matches (secret rotation)", () => {
    const good = sign(now).split(",")[1]
    assert.equal(verifyWebhook(body, `t=${now},v1=deadbeef,${good}`, secret, now), true)
  })
})
