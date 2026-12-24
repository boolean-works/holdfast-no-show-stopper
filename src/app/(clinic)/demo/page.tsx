import type { Metadata } from "next"
import { DemoClient } from "./demo-client"

export const metadata: Metadata = {
  title: "Demo clock",
  description: "Move a labelled demo clock forward and watch reminders go out, cancelled appointments get offered to the waitlist with a 30-minute hold, and deposits settle.",
}

export default function DemoPage() {
  return <DemoClient />
}
