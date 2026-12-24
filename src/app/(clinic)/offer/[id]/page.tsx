import type { Metadata } from "next"
import { Suspense } from "react"
import { Loading } from "@/components/ui"
import { OfferClient } from "./offer-client"

export const metadata: Metadata = { title: "A time opened up", robots: { index: false } }

export function generateStaticParams() {
  return [{ id: "o1" }]
}

export default function OfferPage() {
  return <Suspense fallback={<Loading />}><OfferClient /></Suspense>
}
