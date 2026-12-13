import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Support",
  description: "How to reach Krillo: email, the support form, and the answers to the questions people ask before their first audit.",
  alternates: { canonical: "/support" },
};

export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
