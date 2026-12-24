"use client"

import { Grommet } from "grommet"
import { useServerInsertedHTML } from "next/navigation"
import { useState, type ReactNode } from "react"
import { ServerStyleSheet, StyleSheetManager } from "styled-components"
import { theme } from "./theme"

/** Collect styled-components CSS during server rendering and put it in the HTML stream, so Grommet's styles arrive with the page. */
function StyledRegistry({ children }: { children: ReactNode }) {
  const [sheet] = useState(() => new ServerStyleSheet())
  useServerInsertedHTML(() => {
    const styles = sheet.getStyleElement()
    sheet.instance.clearTag()
    return <>{styles}</>
  })
  if (typeof window !== "undefined") return <>{children}</>
  return <StyleSheetManager sheet={sheet.instance}>{children}</StyleSheetManager>
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <StyledRegistry>
      <Grommet theme={theme} background="background" cssVars>
        {children}
      </Grommet>
    </StyledRegistry>
  )
}
