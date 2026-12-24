import { fromLocal } from "./time"

/** Fictional sample business. Prices in AUD and include GST (the single total price the ACL requires). */
export const CLINIC = {
  name: "Tidewell Skin Clinic",
  suburb: "Richmond",
  city: "Melbourne",
  phone: "(03) 5550 0142",
  email: "hello@example.com",
  /** Opening hours by weekday (0 = Sunday), Melbourne time. */
  hours: { 2: [9, 18], 3: [9, 18], 4: [10, 20], 5: [9, 18], 6: [9, 15] } as Record<number, [number, number]>,
}

export interface Service { id: string; name: string; minutes: number; price: number; deposit: number; blurb: string }

/** Non-prescription treatments only: prescription-only medicines can't be advertised to the public in Australia. */
export const SERVICES: Service[] = [
  { id: "consult", name: "Skin consultation", minutes: 30, price: 60, deposit: 0, blurb: "A skin assessment and a home-care plan." },
  { id: "facial", name: "Signature facial", minutes: 60, price: 165, deposit: 40, blurb: "Cleanse, exfoliation, extractions and mask." },
  { id: "led", name: "LED light session", minutes: 30, price: 75, deposit: 20, blurb: "Red and near-infrared light, on its own or after a facial." },
  { id: "microderm", name: "Microdermabrasion", minutes: 45, price: 140, deposit: 35, blurb: "Crystal-free resurfacing for dull or congested skin." },
  { id: "peel", name: "Superficial peel", minutes: 45, price: 180, deposit: 45, blurb: "A light acid peel, after a consultation." },
]
export const service = (id: string) => SERVICES.find((s) => s.id === id)!

export interface Practitioner { id: string; name: string; initials: string; services: string[]; days: number[] }
export const PRACTITIONERS: Practitioner[] = [
  { id: "ava", name: "Ava Nguyen", initials: "AN", services: ["consult", "facial", "led", "microderm", "peel"], days: [2, 3, 4, 5] },
  { id: "isla", name: "Isla Moretti", initials: "IM", services: ["facial", "led", "microderm"], days: [3, 4, 5, 6] },
  { id: "noah", name: "Noah Petrakis", initials: "NP", services: ["consult", "led", "peel"], days: [2, 4, 6] },
]
export const practitioner = (id: string) => PRACTITIONERS.find((p) => p.id === id)!

/** The demo clock starts here: Monday 1 February 2027, 8:00am in Melbourne. Four weeks of sample history come before it. */
export const DEMO_START = fromLocal(2027, 2, 1, 8, 0)
