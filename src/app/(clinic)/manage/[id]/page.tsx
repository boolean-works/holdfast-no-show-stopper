import type { Metadata } from "next"
import { Suspense } from "react"
import { Loading } from "@/components/ui"
import { ManageClient } from "./manage-client"

export const metadata: Metadata = { title: "Your appointment", robots: { index: false } }

/** Appointment ids live in the visitor's browser, so the page is a shell that reads the id on the client. */
export function generateStaticParams() {
  return [{ id: "a1" }]
}

export default function ManagePage() {
  return <Suspense fallback={<Loading />}><ManageClient /></Suspense>
}
