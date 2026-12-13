import Link from "next/link";
import { Command } from "@/components/landing/orange/Hero";
import sample from "@/lib/engine/sample.json";
import { CATALOG } from "@/lib/engine/catalog";

export const metadata = { title: "Documentation", alternates: { canonical: "/docs" } };
export default function Docs() {
  const finding = sample.findings.find((f) => f.checkId === "search.duplicate-titles")!;
  return (
    <section className="commerce reading">
      <div className="wrap">
        <p className="lbl">Krillo / Docs</p>
        <h1>Run and read an audit</h1>
        <h2>Run Krillo locally</h2>
        <p>
          Install Node.js and open a terminal at the root of a Krillo checkout. Replace{" "}
          <code>yourdomain.com</code> with a site you own or are authorised to test. This command installs
          the dependencies and runs the audit.
        </p>
        <Command />
        <h2>What can structured data prove?</h2>
        <p>
          Krillo looks for Organization or LocalBusiness entries in the JSON-LD markup on each page it
          crawls. The markup tells you what a site declares. It can’t tell you whether the business name or
          address is correct.
        </p>
        <Link href="/checks">Browse all {CATALOG.length} checks →</Link>
        <h2>Worked example: three pages, one title</h2>
        <p>The saved Node.js audit found the same title tag at three addresses.</p>
        {finding.check?.evidence.map((e) => (
          <pre key={e.id}>
            {e.source}
            {"\n"}
            {e.excerpt}
          </pre>
        ))}
        <p>
          {finding.fix[0]} After publishing, audit the site again and check that each title appears only
          once.
        </p>
        <Link href="/sample#f-search.duplicate-titles">Open the full finding →</Link>
      </div>
    </section>
  );
}
