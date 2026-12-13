import type { Metadata } from "next";
import { openGraphFor } from "@/lib/site";
import sampleJson from "@/lib/engine/sample.json";
import { EvidenceReport } from "@/components/report/EvidenceReport";
import type { EvidenceReport as Report } from "@/lib/report/load";

export const metadata: Metadata = {
  title: "Sample report",
  alternates: { canonical: "/sample" },
  openGraph: openGraphFor(
    "Sample report",
    "A real Krillo audit, unedited: four questions answered from stored checks, every finding with the response it came from.",
    "/sample",
  ),
  description: "A real Krillo audit, unedited: four questions answered from stored checks, every finding with the response it came from.",
};

// A real scan written by scripts/make-sample.ts, rendered by the same component
// as a live report. Nothing on it is typed by hand.
export default function SamplePage() {
  return <EvidenceReport report={sampleJson as unknown as Report} viewerId={null} mode="sample" />;
}
