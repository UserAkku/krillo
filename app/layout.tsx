import type { Metadata } from "next";
import { Anton, Playfair_Display, Inter } from "next/font/google";
import "./globals.css";
import "./orange.css";
import { Navbar } from "@/components/shared/Navbar";
import { Footer } from "@/components/shared/Footer";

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

const TITLE = "Krillo | Website audit with the evidence and the fix";
const DESCRIPTION =
  "Krillo audits a site for AI visibility, search, speed and trust, and shows the evidence and the fix for every finding. 38 checks, under a minute.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL ?? "http://localhost:3000"),
  title: TITLE,
  description: DESCRIPTION,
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

import { ClientFooterWrapper } from "@/components/shared/ClientFooterWrapper";
import { ChromeFooter, ChromeNav } from "@/components/shared/Chrome";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read the session on the server so the header is right in the first paint,
  // on every route, instead of waiting for the client to fetch it.
  const session = await auth();

  return (
    <html lang="en" className={`${anton.variable} ${playfair.variable} ${inter.variable}`} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text-primary)]">
        <NextTopLoader color="#1C1919" height={4} showSpinner={false} shadow="none" zIndex={1600} />
        <Providers>
          <ChromeNav session={session} />
          <main className="flex-1">{children}</main>
          <ClientFooterWrapper>
            <ChromeFooter />
          </ClientFooterWrapper>
        </Providers>
      </body>
    </html>
  );
}
