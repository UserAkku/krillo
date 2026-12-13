import { CATALOG } from "@/lib/engine/catalog";

/**
 * The site's own address, in one place.
 *
 * Production is served from www.krillo.tech: the apex answers with a 308 to www,
 * so a canonical URL, a sitemap entry or a structured-data URL that names the
 * apex points at a redirect instead of the page. Everything that needs an
 * absolute URL reads it from here.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.krillo.tech").replace(/\/+$/, "");

export const SITE_NAME = "Krillo";

export const CONTACT_EMAIL = "akhileshkumaroffical@gmail.com";

export const SITE_TITLE = "Website audit with the evidence and the fix";

export const SITE_DESCRIPTION =
  `Krillo audits a site for AI visibility, search, speed and trust, and shows the evidence and the fix for every finding. ${CATALOG.length} checks, under a minute.`;

/**
 * The Open Graph block for one page.
 *
 * Next merges metadata shallowly, so a page that sets openGraph replaces the
 * layout's whole block. Building it from one function keeps og:url pointing at
 * the page it describes instead of at the homepage.
 */
export function openGraphFor(title: string, description: string, path: string) {
  return {
    title,
    description,
    url: absoluteUrl(path),
    siteName: SITE_NAME,
    type: "website" as const,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Krillo: your site is leaking customers, find where.",
      },
    ],
  };
}

/** An absolute URL for a path on this site, always on the canonical host. */
export function absoluteUrl(path = "/"): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
