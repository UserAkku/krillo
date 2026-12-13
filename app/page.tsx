import { Hero } from "@/components/landing/orange/Hero";
import { Sections } from "@/components/landing/orange/Sections";
import "@/components/landing/orange/landing.css";
import sampleJson from "@/lib/engine/sample.json";
import { CATALOG } from "@/lib/engine/catalog";
import type { EvidenceReport } from "@/lib/report/load";

export const viewport = { themeColor: "#ff803f" };

const sample = sampleJson as unknown as EvidenceReport;
const duplicate = sample.findings.find((f) => f.checkId === "search.duplicate-titles")!;

export default function HomePage() {
  return (
    <>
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
