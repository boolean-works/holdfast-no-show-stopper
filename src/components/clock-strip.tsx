"use client"

import { Box, Button, Text } from "grommet"
import { Clock as ClockIcon } from "grommet-icons"
import Link from "next/link"
import { nextAt } from "@/engine/engine"
import { HOUR, whenLabel } from "@/engine/time"
import { useDemo } from "@/lib/demo"

/** The demo clock, on every clinic page. Time only moves when the visitor presses a button. */
export function ClockStrip() {
  const d = useDemo()
  const next = d.state ? nextAt(d.state, d.now) : null
  return (
    <section aria-label="Demo clock" className="clock-strip">
      <Box direction="row" wrap align="center" gap="small" pad={{ horizontal: "medium", vertical: "xsmall" }} width={{ max: "1180px" }} margin="auto" fill="horizontal">
        <Box direction="row" align="center" gap="xsmall" margin={{ right: "small" }}>
          <ClockIcon color="#f4ecdc" size="18px" aria-hidden />
          <Text weight={700} color="#f4ecdc" size="15px">DEMO CLOCK</Text>
          <Text weight={700} color="white" className="tabular" data-testid="clock">{whenLabel(d.now)}</Text>
        </Box>
        <Box direction="row" gap="xsmall" wrap>
          <Button size="small" label="+1 hour" onClick={() => d.moveTo(d.now + HOUR)} disabled={!d.ready} className="strip-btn" />
          <Button size="small" label="Next event" onClick={() => next && d.moveTo(next)} disabled={!d.ready || !next} className="strip-btn" />
          <Link href="/demo" className="strip-link">All controls</Link>
        </Box>
      </Box>
    </section>
  )
}
