import { Hero } from "@/components/landing/orange/Hero";
import { Sections } from "@/components/landing/orange/Sections";
import "@/components/landing/orange/landing.css";
import sampleJson from "@/lib/engine/sample.json";
import { CATALOG } from "@/lib/engine/catalog";
import type { EvidenceReport } from "@/lib/report/load";
import type { Metadata } from "next";
import { questions } from "@/components/landing/orange/Sections";
import { absoluteUrl } from "@/lib/site";

export const viewport = { themeColor: "#ff803f" };

// The homepage canonical is itself: no trailing slash games, no query strings.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// The same six questions the page shows, in the form a machine can read. Google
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
const duplicate = sample.findings.find((f) => f.checkId === "search.duplicate-titles")!;

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <Hero
        checkCount={CATALOG.length}
        sample={{
          host: sample.audit.host,
          createdAtLabel: new Intl.DateTimeFormat("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Kolkata",
          }).format(new Date(sample.audit.createdAt)),
          pillars: sample.pillars,
          measured: duplicate.measured,
          sources: duplicate.check?.evidence.map((e) => e.source) ?? [],
        }}
      />
      <Sections finding={duplicate} />
    </>
  );
}
