"use client"

import { Box, Spinner, Text } from "grommet"
import type { ReactNode } from "react"
import { C } from "./theme"

const AUD = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 })
export const money = (n: number) => AUD.format(n)
export const pct = (x: number) => `${(x * 100).toFixed(x > 0 && x < 0.1 ? 1 : 0)}%`

type Tone = "ok" | "warn" | "bad" | "info" | "plain"
const TONE: Record<Tone, { bg: string; fg: string }> = {
  ok: { bg: C.okBg, fg: C.kelpDeep },
  warn: { bg: C.amberBg, fg: C.amber },
  bad: { bg: C.coralBg, fg: "#8f3320" },
  info: { bg: "#e1eef0", fg: "#1f515b" },
  plain: { bg: "#e8efe9", fg: C.ink2 },
}

export function Pill({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  const t = TONE[tone]
  return (
    <Box as="span" background={t.bg} round="large" pad={{ horizontal: "10px", vertical: "1px" }} style={{ display: "inline-flex" }}>
      <Text size="14px" weight={700} color={t.fg}>{children}</Text>
    </Box>
  )
}

export function Loading({ label = "Loading the sample clinic" }: { label?: string }) {
  return (
    <Box direction="row" gap="small" align="center" pad="medium" role="status" style={{ minHeight: "60vh", alignItems: "flex-start" }}>
      <Spinner color="kelp" a11yTitle={label} />
      <Text>{label}…</Text>
    </Box>
  )
}

export function Failed() {
  return (
    <Box pad="medium" background="coral-bg" round="small" role="alert">
      <Text>The sample clinic didn&apos;t load. Refresh the page to try again.</Text>
    </Box>
  )
}

export function Stat({ label, value, note, tone, children }: { label: string; value: string; note?: ReactNode; tone?: "bad" | "ok"; children?: ReactNode }) {
  return (
    <Box background="background-front" round="14px" border={{ color: "border" }} pad="medium" gap="xsmall">
      <Text size="15px" weight={600} color="text-weak">{label}</Text>
      <Text size="34px" weight={700} className="tabular" color={tone === "bad" ? C.coral : tone === "ok" ? C.kelp : "text-strong"} style={{ fontFamily: "var(--font-head)", lineHeight: "40px" }}>{value}</Text>
      {note && <Text size="15px" color="text-weak">{note}</Text>}
      {children}
    </Box>
  )
}
