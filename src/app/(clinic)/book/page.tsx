import type { Metadata } from "next"
import { BookClient } from "./book-client"

export const metadata: Metadata = {
  title: "Book an appointment",
  description: "Book a treatment at the sample clinic: pick a time, read the deposit and refund rules before paying, accept the policy, and get a calendar invite.",
}

export default function BookPage() {
  return <BookClient />
}
