import type { Metadata } from "next";

/** A sign-in form is not a search result: crawlable so the noindex is seen, but not indexed. */
export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Krillo to run an audit and keep the report on your dashboard.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
