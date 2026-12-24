import type { MetadataRoute } from "next"
import { SITE } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/book", "/demo", "/dashboard", "/policy", "/how-it-works"].map((p) => ({ url: `${SITE}${p}` }))
}
