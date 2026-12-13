import { Hero } from "@/components/landing/orange/Hero";
import { ExampleReport, Sections, questions } from "@/components/landing/orange/Sections";
import "@/components/landing/orange/landing.css";
import sampleJson from "@/lib/engine/sample.json";
import { CATALOG } from "@/lib/engine/catalog";
import type { EvidenceReport } from "@/lib/report/load";
import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/site";

export const viewport = { themeColor: "#ff803f" };

// The homepage canonical is itself: no trailing slash games, no query strings.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// The same five questions the page shows, in the form a machine can read. Google
// stopped showing FAQ rich results for sites like this one, so this is here for
// the assistants and the parsers, not for a bigger snippet.
const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": absoluteUrl("/#faq"),
  mainEntity: questions.map(([q, a]) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
};

const sample = sampleJson as unknown as EvidenceReport;

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <Hero checkCount={CATALOG.length}>
        <ExampleReport />
      </Hero>
      <Sections findings={sample.findings} />
    </>
  );
}
