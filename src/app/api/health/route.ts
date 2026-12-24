import { connection } from "next/server"
import { stripeOn } from "@/lib/stripe"
import { SEED_VERSION } from "@/engine/version"

export async function GET() {
  await connection()
  return Response.json({ ok: true, stripe: stripeOn(), messaging: "outbox-only", sample: SEED_VERSION })
}
