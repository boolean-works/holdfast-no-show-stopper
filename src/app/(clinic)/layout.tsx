import type { ReactNode } from "react"
import { ClockStrip } from "@/components/clock-strip"
import { DemoProvider } from "@/lib/demo"

export default function ClinicLayout({ children }: { children: ReactNode }) {
  return (
    <DemoProvider>
      <div className="sample-bar">
        <div className="wrap">
          <p style={{ margin: 0, padding: "0.55rem 0", fontSize: "0.95rem" }}>
            <strong>Sample clinic.</strong> Tidewell Skin Clinic in Richmond, Melbourne is fictional. Deposits run in sandbox mode and messages go to an on-screen outbox: no card is charged and nothing is sent.
          </p>
        </div>
      </div>
      <ClockStrip />
      {children}
    </DemoProvider>
  )
}
