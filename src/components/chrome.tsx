"use client"

import { Box, Button, Text } from "grommet"
import { Close, Menu } from "grommet-icons"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense, useState } from "react"
import { Mark } from "./brand"

const NAV = [
  { href: "/book", label: "Book" },
  { href: "/demo", label: "Demo clock" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/policy", label: "Policy" },
  { href: "/how-it-works", label: "How it works" },
]

function Links({ path, block, onPick }: { path: string; block?: boolean; onPick?: () => void }) {
  return NAV.map((n) => {
    const here = path === n.href || path.startsWith(n.href + "/")
    return (
      <Link key={n.href} href={n.href} aria-current={here ? "page" : undefined} onClick={onPick} className={`nav-link${here ? " here" : ""}${block ? " block" : ""}`}>
        {n.label}
      </Link>
    )
  })
}

/** The current page is only known at request time on routes with ids, so the highlighted links sit in their own Suspense boundary. */
function CurrentLinks(p: { block?: boolean; onPick?: () => void }) {
  return <Links path={usePathname()} {...p} />
}
const NavLinks = (p: { block?: boolean; onPick?: () => void }) => (
  <Suspense fallback={<Links path="" {...p} />}><CurrentLinks {...p} /></Suspense>
)

export function Header() {
  const [open, setOpen] = useState(false)
  return (
    <header className="site-header">
      <Box direction="row" align="center" justify="between" pad={{ horizontal: "medium", vertical: "small" }} width={{ max: "1180px" }} margin="auto" fill="horizontal" gap="small">
        <Link href="/" className="brand-link" aria-label="Holdfast home">
          <Mark />
          <Text weight={700} size="20px" className="brand-word">Holdfast</Text>
        </Link>
        <nav aria-label="Main" className="nav-wide"><NavLinks /></nav>
        <div className="nav-narrow">
          <Button icon={open ? <Close color="kelp" /> : <Menu color="kelp" />} label="Menu" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)} />
        </div>
      </Box>
      {open && (
        <nav id="mobile-nav" aria-label="Main menu" className="nav-mobile">
          <NavLinks block onPick={() => setOpen(false)} />
        </nav>
      )}
    </header>
  )
}

export function Footer() {
  return (
    <footer className="site-footer">
      <Box width={{ max: "1180px" }} margin="auto" fill="horizontal" pad={{ horizontal: "medium", vertical: "large" }} gap="xsmall">
        <Text as="p" margin="none" size="15px">
          Holdfast is a Boolean Works product · <a href="https://booleanworks.com" className="u">booleanworks.com</a>
        </Text>
        <Text as="p" margin="none" size="15px">Business details shown are sample content. Tidewell Skin Clinic is fictional, and nothing on this site charges a card or sends a message.</Text>
      </Box>
    </footer>
  )
}
