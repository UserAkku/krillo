import type { Metadata } from "next";
import { Anton, Playfair_Display, Inter } from "next/font/google";
import "./globals.css";
import "./orange.css";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { SiteJsonLd } from "@/components/seo/SiteJsonLd";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const TITLE = `${SITE_TITLE} | ${SITE_NAME}`;
const DESCRIPTION = SITE_DESCRIPTION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Pages give their own subject; the brand is appended once, here.
  title: { default: TITLE, template: `%s | ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  category: "technology",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Krillo",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Krillo: your site is leaking customers, find where." }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
  },
};

import { Providers } from "./providers";
import NextTopLoader from "nextjs-toploader";
import { auth } from "@/lib/auth";

import { ChromeFooter, ChromeNav } from "@/components/shared/Chrome";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read the session on the server so the header is right in the first paint,
  // on every route, instead of waiting for the client to fetch it.
  const session = await auth();

  return (
    <html lang="en" className={`${anton.variable} ${playfair.variable} ${inter.variable}`} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <SiteJsonLd />
        <NextTopLoader color="#1C1919" height={4} showSpinner={false} shadow="none" zIndex={1600} />
        <Providers>
          <div className="krillo-orange app-shell">
          <ChromeNav session={session} />
          <main className="flex-1">{children}</main>
          <ChromeFooter session={session} />
          </div>
        </Providers>
      </body>
    </html>
  );
}
