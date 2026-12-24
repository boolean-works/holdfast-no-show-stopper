import type { Metadata } from "next"
import { sample } from "@/lib/sample"
import { DashboardClient } from "./dashboard-client"

export const metadata: Metadata = {
  title: "Dashboard",
  description: "No-show rate, refilled slots and deposits held, each computed from the event log, with the formula next to the number.",
}

export default function DashboardPage() {
  return <DashboardClient initial={sample().st} />
}
