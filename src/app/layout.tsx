import type { Metadata, Viewport } from "next"
import { Azeret_Mono, Hanken_Grotesk, Newsreader } from "next/font/google"
import { Footer, Header } from "@/components/chrome"
import { Providers } from "@/components/providers"
import { SITE } from "@/lib/site"
import "./globals.css"

const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", display: "swap", weight: ["500", "600"] })
const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken", display: "swap" })
const azeret = Azeret_Mono({ subsets: ["latin"], variable: "--font-azeret", display: "swap", weight: ["400", "500"] })

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Holdfast · No-show stopper for appointment businesses", template: "%s · Holdfast" },
  description: "Deposits, a 48/24/2-hour reminder ladder with one-tap confirm, and a waitlist that refills cancelled appointments with a timed hold. Every number on the dashboard comes from the event log.",
  openGraph: { type: "website", siteName: "Holdfast", images: ["/og.png"] },
  icons: { icon: "/icon.svg" },
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#24573f" }

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-AU" className={`${newsreader.variable} ${hanken.variable} ${azeret.variable}`}>
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <Providers>
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  )
}
